-- ==============================================================================
-- تحديث بوابة الملاكين السحابية (مفاتيح تطبيق KeyGen الثابتة فقط — إلغاء الأكواد التجريبية)
-- 100% آمن للتنفيذ على قاعدة البيانات الحية (لا يحذف أي مدرسة أو طالب أو درجة)
-- طريقة التشغيل: Supabase Dashboard -> SQL Editor -> New Query -> لصق -> Run
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.directorate_pool_keys (
    pool TEXT PRIMARY KEY CHECK (pool IN ('primary', 'secondary')),
    access_pin TEXT NOT NULL,
    label TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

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

-- 4. الدالة السحابية الآمنة للقراءة فقط للملاكين (بالتحقق الرياضي + التثبيت التلقائي للمفتاحين الثابتين)
-- أول مفتاح صالح يُدخل لملاك الابتدائي (MLK-PRI-...) أو ملاك الثانوي (MLK-SEC-...) يُثبّت تلقائياً كمفتاح ثابت لذلك الملاك!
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
    schools_json JSONB := '[]'::jsonb;
BEGIN
    IF clean_key = '' THEN
        RETURN jsonb_build_object(
            'authorized', FALSE,
            'message', 'يرجى إدخال مفتاح الملاك المولّد من تطبيق توليد المفاتيح (MLK-PRI-... أو MLK-SEC-...).'
        );
    END IF;

    -- التحقق الرياضي من صحة المفتاح المولّد من تطبيق Master KeyGen
    detected_pool := public.verify_directorate_keygen(clean_key);
    IF detected_pool IS NULL THEN
        RETURN jsonb_build_object(
            'authorized', FALSE,
            'message', 'مفتاح الملاك غير صالح أو تجريبي. يجب استخدام مفتاح رسمي مولّد من تطبيق توليد المفاتيح (MLK-PRI للابتدائي أو MLK-SEC للثانوي).'
        );
    END IF;

    matched_label := CASE
        WHEN detected_pool = 'primary' THEN 'ملاك التعليم الابتدائي المعزول'
        ELSE 'ملاك التعليم الثانوي الموحد (متوسط + إعدادي + ثانوي)'
    END;

    -- التحقق من المفتاح الثابت المثبّت في السحابة لهذا الملاك (أو تثبيته تلقائياً عند أول دخول)
    SELECT UPPER(BTRIM(k.access_pin))
    INTO pinned_key
    FROM public.directorate_pool_keys k
    WHERE k.pool = detected_pool
    LIMIT 1;

    IF pinned_key IS NULL OR pinned_key = '' THEN
        INSERT INTO public.directorate_pool_keys (pool, access_pin, label, updated_at)
        VALUES (detected_pool, clean_key, matched_label, NOW())
        ON CONFLICT (pool) DO UPDATE
            SET access_pin = EXCLUDED.access_pin,
                label = EXCLUDED.label,
                updated_at = NOW();
    ELSIF pinned_key <> clean_key THEN
        RETURN jsonb_build_object(
            'authorized', FALSE,
            'message', 'تم رفض الدخول: يوجد مفتاح ثابت آخر معتمد لهذا الملاك في السحابة. استخدم المفتاح الثابت المعتمد أو أعد تعيينه من Supabase.'
        );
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
        'fetched_at', NOW(),
        'schools', schools_json
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_keygen_checksum(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.verify_directorate_keygen(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_directorate_staffing(TEXT) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

SELECT 'تم إلغاء الأكواد التجريبية وتفعيل نظام مفتاحي الملاك الثابتين من تطبيق المفاتيح بنجاح!' AS status;
