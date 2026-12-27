-- ==============================================================================
-- تحديث بوابة الملاكين السحابية + كود ربط الهواتف المتعدد (لموظفي الملاك والمشرفين)
-- 100% آمن للتنفيذ على قاعدة البيانات الحية (لا يحذف أي مدرسة أو طالب أو درجة)
-- طريقة التشغيل: Supabase Dashboard -> SQL Editor -> New Query -> لصق -> Run
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.directorate_pool_keys (
    pool TEXT PRIMARY KEY CHECK (pool IN ('primary', 'secondary')),
    access_pin TEXT NOT NULL,
    label TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- إضافة أعمدة كود ربط الهواتف المتعدد (يولّده سطح المكتب ويدخل به موظفو الملاك والمشرفون معاً)
ALTER TABLE public.directorate_pool_keys
    ADD COLUMN IF NOT EXISTS mobile_access_code TEXT,
    ADD COLUMN IF NOT EXISTS mobile_code_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS mobile_code_updated_at TIMESTAMPTZ;

ALTER TABLE public.directorate_pool_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS directorate_pool_keys_deny_all ON public.directorate_pool_keys;
CREATE POLICY directorate_pool_keys_deny_all ON public.directorate_pool_keys
    FOR ALL TO anon, authenticated
    USING (false)
    WITH CHECK (false);

REVOKE ALL ON TABLE public.directorate_pool_keys FROM anon, authenticated;
GRANT ALL ON TABLE public.directorate_pool_keys TO service_role;

-- 1. حذف الأكواد التجريبية القديمة (1111 / 2222 / 2026) نهائياً
DELETE FROM public.directorate_pool_keys
WHERE BTRIM(access_pin) IN ('1111', '2222', '2026');

-- 2. دالة حساب التوقيع الرياضي المطابقة 100% لتطبيق توليد المفاتيح (Master KeyGen)
CREATE OR REPLACE FUNCTION public.compute_keygen_checksum(p_base TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    clean TEXT := REGEXP_REPLACE(UPPER(COALESCE(p_base, '')), '[^0-9A-Z]', '', 'g');
    h INTEGER := 21930; -- 0x55AA
    i INTEGER;
    ch_code INTEGER;
BEGIN
    FOR i IN 1..CHAR_LENGTH(clean) LOOP
        ch_code := ASCII(SUBSTRING(clean FROM i FOR 1));
        h := ((h * 31) + ch_code) & 65535;
    END LOOP;
    RETURN UPPER(LPAD(TO_HEX(h & 255), 2, '0'));
END;
$$;

-- 3. دالة فحص مفتاح الملاك المولّد من تطبيق المفاتيح (MLK-PRI-... أو MLK-SEC-...)
CREATE OR REPLACE FUNCTION public.verify_directorate_keygen(p_key TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    clean_key TEXT := UPPER(BTRIM(COALESCE(p_key, '')));
    parts TEXT[];
    base_part TEXT;
    sig_part TEXT;
BEGIN
    parts := STRING_TO_ARRAY(clean_key, '-');
    IF ARRAY_LENGTH(parts, 1) <> 5 THEN
        RETURN NULL;
    END IF;

    IF parts[1] <> 'MLK' OR parts[2] NOT IN ('PRI', 'SEC') THEN
        RETURN NULL;
    END IF;

    sig_part := parts[5];
    IF CHAR_LENGTH(sig_part) <> 2 THEN
        RETURN NULL;
    END IF;

    base_part := parts[1] || '-' || parts[2] || '-' || parts[3] || '-' || parts[4];
    IF public.compute_keygen_checksum(base_part) <> sig_part THEN
        RETURN NULL;
    END IF;

    IF parts[2] = 'PRI' THEN
        RETURN 'primary';
    END IF;
    RETURN 'secondary';
END;
$$;

-- 4. دالة مساعدة لتوليد كود فريق ملاك جديد للهواتف (DIR-PRI-XXXX-CC أو DIR-SEC-XXXX-CC)
CREATE OR REPLACE FUNCTION public.generate_directorate_mobile_code(p_pool TEXT)
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
    prefix TEXT := CASE WHEN p_pool = 'primary' THEN 'DIR-PRI' ELSE 'DIR-SEC' END;
    rnd_num TEXT := LPAD((FLOOR(RANDOM() * 9000) + 1000)::INT::TEXT, 4, '0');
    rnd_hex TEXT := UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 4));
    base_str TEXT;
    chk TEXT;
BEGIN
    base_str := prefix || '-' || rnd_num || '-' || rnd_hex;
    chk := public.compute_keygen_checksum(base_str);
    RETURN base_str || '-' || chk;
END;
$$;

-- 5. دالة إدارة كود ربط الهواتف من بوابة الملاك في سطح المكتب (جلب / توليد جديد وإلغاء القديم / إيقاف / تفعيل)
-- لا تعمل إلا بمفتاح الملاك الرئيسي المعتمد في سطح المكتب (MLK-PRI-... أو MLK-SEC-...)
CREATE OR REPLACE FUNCTION public.manage_directorate_mobile_code(
    p_master_pin TEXT,
    p_action TEXT DEFAULT 'get'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_key TEXT := UPPER(BTRIM(COALESCE(p_master_pin, '')));
    clean_action TEXT := LOWER(BTRIM(COALESCE(p_action, 'get')));
    detected_pool TEXT := NULL;
    pinned_key TEXT := NULL;
    matched_label TEXT := NULL;
    cur_mobile_code TEXT := NULL;
    cur_enabled BOOLEAN := TRUE;
    cur_updated TIMESTAMPTZ := NULL;
BEGIN
    detected_pool := public.verify_directorate_keygen(clean_key);
    IF detected_pool IS NULL THEN
        RETURN jsonb_build_object(
            'authorized', FALSE,
            'message', 'لا يمكن إدارة كود الهواتف إلا بمفتاح الملاك الرئيسي المعتمد (MLK-PRI أو MLK-SEC).'
        );
    END IF;

    matched_label := CASE
        WHEN detected_pool = 'primary' THEN 'ملاك التعليم الابتدائي المعزول'
        ELSE 'ملاك التعليم الثانوي الموحد (متوسط + إعدادي + ثانوي)'
    END;

    SELECT UPPER(BTRIM(k.access_pin)), k.mobile_access_code, COALESCE(k.mobile_code_enabled, TRUE), k.mobile_code_updated_at
    INTO pinned_key, cur_mobile_code, cur_enabled, cur_updated
    FROM public.directorate_pool_keys k
    WHERE k.pool = detected_pool
    LIMIT 1;

    IF pinned_key IS NULL OR pinned_key = '' THEN
        cur_mobile_code := public.generate_directorate_mobile_code(detected_pool);
        cur_enabled := TRUE;
        cur_updated := NOW();
        INSERT INTO public.directorate_pool_keys (pool, access_pin, label, mobile_access_code, mobile_code_enabled, mobile_code_updated_at, updated_at)
        VALUES (detected_pool, clean_key, matched_label, cur_mobile_code, TRUE, cur_updated, NOW())
        ON CONFLICT (pool) DO UPDATE
            SET access_pin = EXCLUDED.access_pin,
                label = EXCLUDED.label,
                mobile_access_code = EXCLUDED.mobile_access_code,
                mobile_code_enabled = TRUE,
                mobile_code_updated_at = NOW(),
                updated_at = NOW();
    ELSIF pinned_key <> clean_key THEN
        RETURN jsonb_build_object(
            'authorized', FALSE,
            'message', 'مفتاح الملاك الرئيسي غير مطابق للمفتاح المثبّت في السحابة.'
        );
    ELSE
        IF cur_mobile_code IS NULL OR BTRIM(cur_mobile_code) = '' OR clean_action = 'rotate' THEN
            cur_mobile_code := public.generate_directorate_mobile_code(detected_pool);
            cur_enabled := TRUE;
            cur_updated := NOW();
            UPDATE public.directorate_pool_keys
            SET mobile_access_code = cur_mobile_code,
                mobile_code_enabled = TRUE,
                mobile_code_updated_at = cur_updated,
                updated_at = NOW()
            WHERE pool = detected_pool;
        ELSIF clean_action = 'disable' THEN
            cur_enabled := FALSE;
            cur_updated := NOW();
            UPDATE public.directorate_pool_keys
            SET mobile_code_enabled = FALSE,
                mobile_code_updated_at = cur_updated,
                updated_at = NOW()
            WHERE pool = detected_pool;
        ELSIF clean_action = 'enable' THEN
            cur_enabled := TRUE;
            cur_updated := NOW();
            UPDATE public.directorate_pool_keys
            SET mobile_code_enabled = TRUE,
                mobile_code_updated_at = cur_updated,
                updated_at = NOW()
            WHERE pool = detected_pool;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'authorized', TRUE,
        'pool', detected_pool,
        'label', matched_label,
        'mobile_access_code', cur_mobile_code,
        'mobile_code_enabled', cur_enabled,
        'mobile_code_updated_at', cur_updated
    );
END;
$$;

-- 6. الدالة السحابية الآمنة للقراءة فقط للملاكين
-- تقبل الآن:
--   أ) مفتاح الملاك الرئيسي (MLK-PRI-... / MLK-SEC-...) لسطح المكتب أو رئيس الملاك
--   ب) كود ربط الهواتف المتعدد (DIR-PRI-... / DIR-SEC-...) المولّد من بوابة الملاك بسطح المكتب لموظفي الملاك والمشرفين (يفتح على عدة هواتف بنفس الوقت!)
CREATE OR REPLACE FUNCTION public.get_directorate_staffing(
    p_pool_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_key TEXT := UPPER(BTRIM(COALESCE(p_pool_pin, '')));
    detected_pool TEXT := NULL;
    pinned_key TEXT := NULL;
    matched_label TEXT := NULL;
    access_mode TEXT := 'master';
    mobile_enabled BOOLEAN := TRUE;
    schools_json JSONB := '[]'::jsonb;
BEGIN
    IF clean_key = '' THEN
        RETURN jsonb_build_object(
            'authorized', FALSE,
            'message', 'يرجى إدخال كود ربط بوابة الملاك (DIR-PRI / DIR-SEC) أو مفتاح الملاك الرسمي.'
        );
    END IF;

    -- المسار (أ): كود فريق الملاك للهواتف المولّد من بوابة الملاك بسطح المكتب (DIR-PRI-... أو DIR-SEC-...)
    IF clean_key LIKE 'DIR-PRI-%' OR clean_key LIKE 'DIR-SEC-%' THEN
        access_mode := 'mobile_team';
        SELECT k.pool, k.label, COALESCE(k.mobile_code_enabled, TRUE)
        INTO detected_pool, matched_label, mobile_enabled
        FROM public.directorate_pool_keys k
        WHERE UPPER(BTRIM(COALESCE(k.mobile_access_code, ''))) = clean_key
        LIMIT 1;

        IF detected_pool IS NULL THEN
            RETURN jsonb_build_object(
                'authorized', FALSE,
                'revoked', TRUE,
                'message', 'كود فريق الملاك غير صحيح أو تم تغييره من بوابة الملاك في سطح المكتب. يرجى أخذ الكود الجديد من مسؤول الملاك.'
            );
        END IF;

        IF mobile_enabled = FALSE THEN
            RETURN jsonb_build_object(
                'authorized', FALSE,
                'revoked', TRUE,
                'message', 'تم إيقاف دخول الهواتف مؤقتاً من قبل مسؤول بوابة الملاك في سطح المكتب.'
            );
        END IF;
    ELSE
        -- المسار (ب): مفتاح الملاك الرئيسي المولّد من تطبيق المفاتيح (MLK-PRI-... أو MLK-SEC-...)
        access_mode := 'master';
        detected_pool := public.verify_directorate_keygen(clean_key);
        IF detected_pool IS NULL THEN
            RETURN jsonb_build_object(
                'authorized', FALSE,
                'message', 'الرمز غير صالح. أدخل كود الهواتف الصادر من بوابة الملاك بسطح المكتب (DIR-...) أو مفتاح الملاك الرسمي (MLK-...).'
            );
        END IF;

        matched_label := CASE
            WHEN detected_pool = 'primary' THEN 'ملاك التعليم الابتدائي المعزول'
            ELSE 'ملاك التعليم الثانوي الموحد (متوسط + إعدادي + ثانوي)'
        END;

        SELECT UPPER(BTRIM(k.access_pin))
        INTO pinned_key
        FROM public.directorate_pool_keys k
        WHERE k.pool = detected_pool
        LIMIT 1;

        IF pinned_key IS NULL OR pinned_key = '' THEN
            INSERT INTO public.directorate_pool_keys (pool, access_pin, label, mobile_access_code, mobile_code_enabled, mobile_code_updated_at, updated_at)
            VALUES (detected_pool, clean_key, matched_label, public.generate_directorate_mobile_code(detected_pool), TRUE, NOW(), NOW())
            ON CONFLICT (pool) DO UPDATE
                SET access_pin = EXCLUDED.access_pin,
                    label = EXCLUDED.label,
                    updated_at = NOW();
        ELSIF pinned_key <> clean_key THEN
            RETURN jsonb_build_object(
                'authorized', FALSE,
                'message', 'تم رفض الدخول: يوجد مفتاح ثابت آخر معتمد لهذا الملاك في السحابة.'
            );
        END IF;
    END IF;

    -- جلب ملخص الملاك + المدرسين الفعليين + الجدول الأسبوعي للمدارس التابعة لهذا الحوض (قراءة فقط 100% — بدون طلاب أو درجات)
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'school_id', s.id,
            'school_name', s.name,
            'directorate', COALESCE(s.config->'staffing_snapshot'->>'directorate', s.config->>'directorate_name', s.config->>'directorateName', ''),
            'manager_name', COALESCE(s.config->'staffing_snapshot'->>'manager_name', s.config->>'manager_name', s.config->>'managerName', ''),
            'school_gender', COALESCE(s.config->'staffing_snapshot'->>'gender', s.config->>'schoolGender', ''),
            'school_shift', COALESCE(s.config->'staffing_snapshot'->>'shift', s.config->>'schoolShift', ''),
            'teachers_count', COALESCE((SELECT count(*) FROM public.teachers t WHERE t.school_id = s.id), 0),
            'classes_count', COALESCE((SELECT count(*) FROM public.classes c WHERE c.school_id = s.id), 0),
            'updated_at', COALESCE(s.config->'staffing_snapshot'->>'updated_at', s.created_at::text),
            'snapshot', COALESCE(s.config->'staffing_snapshot', '{}'::jsonb),
            'live_teachers', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', t.id,
                        'name', t.name,
                        'specialization', COALESCE(NULLIF(BTRIM(t.specialization), ''), 'عام')
                    )
                    ORDER BY t.name ASC
                )
                FROM public.teachers t
                WHERE t.school_id = s.id
            ), '[]'::jsonb),
            'live_schedule', COALESCE((
                SELECT sc.schedule_map
                FROM public.schedules sc
                WHERE sc.id = s.id OR sc.school_id = s.id
                ORDER BY sc.updated_at DESC NULLS LAST
                LIMIT 1
            ), '{}'::jsonb)
        )
        ORDER BY s.name ASC
    ), '[]'::jsonb)
    INTO schools_json
    FROM public.schools s
    WHERE s.id NOT LIKE 'SCH-LOCAL-%'
      AND s.id <> 'school_01'
      AND (
        (s.config ? 'staffing_snapshot' AND COALESCE(s.config->'staffing_snapshot'->>'tier', '') = detected_pool)
        OR (
            NOT (s.config ? 'staffing_snapshot')
            AND (
                (detected_pool = 'primary' AND s.name LIKE '%ابتدائ%')
                OR (detected_pool = 'secondary' AND s.name NOT LIKE '%ابتدائ%')
            )
        )
    );

    RETURN jsonb_build_object(
        'authorized', TRUE,
        'pool', detected_pool,
        'label', matched_label,
        'access_mode', access_mode,
        'fetched_at', NOW(),
        'schools', schools_json
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_keygen_checksum(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.verify_directorate_keygen(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_directorate_mobile_code(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.manage_directorate_mobile_code(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_directorate_staffing(TEXT) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

SELECT 'تم تفعيل كود ربط الهواتف المتعدد لبوابة الملاك (DIR-PRI / DIR-SEC) + التدوير الفوري بنجاح!' AS status;
