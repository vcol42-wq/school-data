-- ==============================================================================
-- البنية الهرمية الوطنية الموحدة لمنظومة The Principal
-- الهيكل القياسي المعتمد (ثوابت وطنية + مديريات فرعية ديناميكية بلا تحيّز لأي محافظة):
--   المستوى 1: البلد / الوزارة (IQ) — ثابت
--   المستوى 2: المحافظة (18 محافظة عراقية) — ثوابت وطنية
--   المستوى 3: المديرية العامة للتربية (23 مديرية عامة منها 6 لبغداد) — ثوابت وطنية
--   المستوى 4: المديرية الفرعية / القسم التربوي — ديناميكي يضيفه المزوّد لأي مديرية عامة بدون تحديث للتطبيق!
--   المستوى 5: المدارس (schools) — مختومة إلزامياً من مزوّد الكود
--
-- آمن 100% للتنفيذ على قاعدة البيانات الحية (Idempotent — لا يحذف أي مدرسة أو طالب أو درجة)
-- طريقة التشغيل: Supabase Dashboard -> SQL Editor -> New Query -> لصق -> Run
-- ==============================================================================

-- 1. جدول الهيكل الإداري الوطني (org_units)
CREATE TABLE IF NOT EXISTS public.org_units (
    code TEXT PRIMARY KEY,
    parent_code TEXT REFERENCES public.org_units(code) ON DELETE RESTRICT,
    level TEXT NOT NULL CHECK (level IN ('country', 'province', 'general_directorate', 'sub_directorate')),
    short_code TEXT NOT NULL,
    name_ar TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 100,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ترقية آمنة للقيد في حال وجود جدول org_units من نسخة سابقة
ALTER TABLE public.org_units DROP CONSTRAINT IF EXISTS org_units_level_check;
ALTER TABLE public.org_units
    ADD CONSTRAINT org_units_level_check
    CHECK (level IN ('country', 'province', 'general_directorate', 'sub_directorate', 'governorate', 'district'));

CREATE INDEX IF NOT EXISTS idx_org_units_parent_level
    ON public.org_units (parent_code, level)
    WHERE is_active = TRUE;

ALTER TABLE public.org_units ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_units_read_public ON public.org_units;
CREATE POLICY org_units_read_public ON public.org_units
    FOR SELECT TO anon, authenticated
    USING (is_active = TRUE);

GRANT SELECT ON TABLE public.org_units TO anon, authenticated;
GRANT ALL ON TABLE public.org_units TO service_role;

-- الثوابت الوطنية الرسمية فقط: العراق (IQ) ← 18 محافظة ← 23 مديرية عامة للتربية
-- (المديريات الفرعية/الأقسام التربوية تضاف ديناميكياً من تطبيق المزوّد لأي مديرية عامة!)
INSERT INTO public.org_units (code, parent_code, level, short_code, name_ar, sort_order) VALUES
    -- المستوى 1: الدولة / الوزارة
    ('IQ', NULL, 'country', 'IQ', 'وزارة التربية — جمهورية العراق', 1),

    -- المستوى 2: المحافظات العراقية الـ 18 (ثوابت وطنية)
    ('PRV-BGD', 'IQ', 'province', 'BGD', 'محافظة بغداد', 10),
    ('PRV-DYL', 'IQ', 'province', 'DYL', 'محافظة ديالى', 11),
    ('PRV-BSR', 'IQ', 'province', 'BSR', 'محافظة البصرة', 12),
    ('PRV-NIN', 'IQ', 'province', 'NIN', 'محافظة نينوى', 13),
    ('PRV-SLH', 'IQ', 'province', 'SLH', 'محافظة صلاح الدين', 14),
    ('PRV-ANB', 'IQ', 'province', 'ANB', 'محافظة الأنبار', 15),
    ('PRV-KRK', 'IQ', 'province', 'KRK', 'محافظة كركوك', 16),
    ('PRV-BBL', 'IQ', 'province', 'BBL', 'محافظة بابل', 17),
    ('PRV-KRB', 'IQ', 'province', 'KRB', 'محافظة كربلاء المقدسة', 18),
    ('PRV-NJF', 'IQ', 'province', 'NJF', 'محافظة النجف الأشرف', 19),
    ('PRV-WST', 'IQ', 'province', 'WST', 'محافظة واسط', 20),
    ('PRV-QDS', 'IQ', 'province', 'QDS', 'محافظة القادسية (الديوانية)', 21),
    ('PRV-MTH', 'IQ', 'province', 'MTH', 'محافظة المثنى', 22),
    ('PRV-DQR', 'IQ', 'province', 'DQR', 'محافظة ذي قار', 23),
    ('PRV-MYS', 'IQ', 'province', 'MYS', 'محافظة ميسان', 24),
    ('PRV-ERB', 'IQ', 'province', 'ERB', 'محافظة أربيل', 25),
    ('PRV-SLM', 'IQ', 'province', 'SLM', 'محافظة السليمانية', 26),
    ('PRV-DHK', 'IQ', 'province', 'DHK', 'محافظة دهوك', 27),

    -- المستوى 3: المديريات العامة للتربية الـ 23 (ثوابت وطنية — 6 لبغداد + 1 لكل محافظة)
    ('KR1', 'PRV-BGD', 'general_directorate', 'KR1', 'المديرية العامة لتربية بغداد / الكرخ الأولى', 101),
    ('KR2', 'PRV-BGD', 'general_directorate', 'KR2', 'المديرية العامة لتربية بغداد / الكرخ الثانية', 102),
    ('KR3', 'PRV-BGD', 'general_directorate', 'KR3', 'المديرية العامة لتربية بغداد / الكرخ الثالثة', 103),
    ('RS1', 'PRV-BGD', 'general_directorate', 'RS1', 'المديرية العامة لتربية بغداد / الرصافة الأولى', 104),
    ('RS2', 'PRV-BGD', 'general_directorate', 'RS2', 'المديرية العامة لتربية بغداد / الرصافة الثانية', 105),
    ('RS3', 'PRV-BGD', 'general_directorate', 'RS3', 'المديرية العامة لتربية بغداد / الرصافة الثالثة', 106),
    ('DYL', 'PRV-DYL', 'general_directorate', 'DYL', 'المديرية العامة لتربية ديالى', 110),
    ('BSR', 'PRV-BSR', 'general_directorate', 'BSR', 'المديرية العامة لتربية البصرة', 120),
    ('NIN', 'PRV-NIN', 'general_directorate', 'NIN', 'المديرية العامة لتربية نينوى', 130),
    ('SLH', 'PRV-SLH', 'general_directorate', 'SLH', 'المديرية العامة لتربية صلاح الدين', 140),
    ('ANB', 'PRV-ANB', 'general_directorate', 'ANB', 'المديرية العامة لتربية الأنبار', 150),
    ('KRK', 'PRV-KRK', 'general_directorate', 'KRK', 'المديرية العامة لتربية كركوك', 160),
    ('BBL', 'PRV-BBL', 'general_directorate', 'BBL', 'المديرية العامة لتربية بابل', 170),
    ('KRB', 'PRV-KRB', 'general_directorate', 'KRB', 'المديرية العامة لتربية كربلاء المقدسة', 180),
    ('NJF', 'PRV-NJF', 'general_directorate', 'NJF', 'المديرية العامة لتربية النجف الأشرف', 190),
    ('WST', 'PRV-WST', 'general_directorate', 'WST', 'المديرية العامة لتربية واسط', 200),
    ('QDS', 'PRV-QDS', 'general_directorate', 'QDS', 'المديرية العامة لتربية القادسية', 210),
    ('MTH', 'PRV-MTH', 'general_directorate', 'MTH', 'المديرية العامة لتربية المثنى', 220),
    ('DQR', 'PRV-DQR', 'general_directorate', 'DQR', 'المديرية العامة لتربية ذي قار', 230),
    ('MYS', 'PRV-MYS', 'general_directorate', 'MYS', 'المديرية العامة لتربية ميسان', 240),
    ('ERB', 'PRV-ERB', 'general_directorate', 'ERB', 'المديرية العامة لتربية أربيل', 250),
    ('SLM', 'PRV-SLM', 'general_directorate', 'SLM', 'المديرية العامة لتربية السليمانية', 260),
    ('DHK', 'PRV-DHK', 'general_directorate', 'DHK', 'المديرية العامة لتربية دهوك', 270)
ON CONFLICT (code) DO UPDATE
    SET parent_code = EXCLUDED.parent_code,
        level = EXCLUDED.level,
        short_code = EXCLUDED.short_code,
        name_ar = EXCLUDED.name_ar,
        sort_order = EXCLUDED.sort_order,
        is_active = TRUE;

-- 2. دالة ديناميكية لإنشاء مديرية فرعية / قسم تربوي تحت أي مديرية عامة (من تطبيق مزوّد الأكواد)
-- تولّد رمزاً قياسياً فريداً (D01, D02, D03...) وتمنع تكرار الاسم داخل نفس المديرية العامة!
CREATE OR REPLACE FUNCTION public.create_sub_directorate(
    p_general_directorate_code TEXT,
    p_name_ar TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    v_gd_code TEXT := UPPER(BTRIM(COALESCE(p_general_directorate_code, '')));
    v_name TEXT := BTRIM(COALESCE(p_name_ar, ''));
    v_existing RECORD;
    v_next_num INTEGER;
    v_short TEXT;
    v_full TEXT;
BEGIN
    IF v_gd_code = '' OR NOT EXISTS (
        SELECT 1 FROM public.org_units WHERE code = v_gd_code AND level IN ('general_directorate', 'governorate')
    ) THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'رمز المديرية العامة غير صالح.');
    END IF;

    IF CHAR_LENGTH(v_name) < 2 THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'يرجى كتابة اسم المديرية الفرعية أو القسم التربوي.');
    END IF;

    -- منع التكرار داخل نفس المديرية العامة (تطبيع عربي)
    SELECT code, short_code, name_ar INTO v_existing
    FROM public.org_units
    WHERE parent_code = v_gd_code
      AND level IN ('sub_directorate', 'district')
      AND REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(BTRIM(name_ar), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ة', 'ه'), '\s+', ' ', 'g')
        = REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(v_name, 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ة', 'ه'), '\s+', ' ', 'g')
    LIMIT 1;

    IF v_existing.code IS NOT NULL THEN
        RETURN jsonb_build_object(
            'success', TRUE,
            'already_exists', TRUE,
            'code', v_existing.code,
            'short_code', v_existing.short_code,
            'name_ar', v_existing.name_ar
        );
    END IF;

    -- توليد الرمز التالي الفريد تلقائياً: D01, D02, D03...
    SELECT COALESCE(COUNT(*), 0) + 1 INTO v_next_num
    FROM public.org_units
    WHERE parent_code = v_gd_code
      AND level IN ('sub_directorate', 'district');

    LOOP
        v_short := 'D' || LPAD(v_next_num::TEXT, 2, '0');
        v_full := v_gd_code || '-' || v_short;
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.org_units WHERE code = v_full);
        v_next_num := v_next_num + 1;
    END LOOP;

    INSERT INTO public.org_units (code, parent_code, level, short_code, name_ar, sort_order)
    VALUES (v_full, v_gd_code, 'sub_directorate', v_short, v_name, 300 + v_next_num);

    RETURN jsonb_build_object(
        'success', TRUE,
        'already_exists', FALSE,
        'code', v_full,
        'short_code', v_short,
        'name_ar', v_name
    );
END;
$$;

-- 3. إضافة أعمدة الختم الإداري القياسي المفهرسة إلى جدول المدارس (schools)
ALTER TABLE public.schools
    ADD COLUMN IF NOT EXISTS country_code TEXT NOT NULL DEFAULT 'IQ',
    ADD COLUMN IF NOT EXISTS governorate_code TEXT,
    ADD COLUMN IF NOT EXISTS district_code TEXT,
    ADD COLUMN IF NOT EXISTS governorate_name TEXT,
    ADD COLUMN IF NOT EXISTS district_name TEXT,
    ADD COLUMN IF NOT EXISTS license_key_stamp TEXT,
    ADD COLUMN IF NOT EXISTS org_verified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_schools_hierarchy_lookup
    ON public.schools (country_code, governorate_code, district_code, id);

CREATE INDEX IF NOT EXISTS idx_schools_gov_code
    ON public.schools (governorate_code)
    WHERE governorate_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_schools_dist_code
    ON public.schools (district_code)
    WHERE district_code IS NOT NULL;

-- 4. جدول مفاتيح بوابات الملاك متعددة النطاقات (مديرية فرعية / مديرية عامة / وزارة)
CREATE TABLE IF NOT EXISTS public.directorate_scope_keys (
    scope_key TEXT PRIMARY KEY,
    pool TEXT NOT NULL CHECK (pool IN ('primary', 'secondary')),
    scope_level TEXT NOT NULL CHECK (scope_level IN ('district', 'governorate', 'national')),
    country_code TEXT NOT NULL DEFAULT 'IQ',
    governorate_code TEXT NOT NULL DEFAULT 'ALL',
    district_code TEXT NOT NULL DEFAULT 'ALL',
    access_pin TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    mobile_access_code TEXT UNIQUE,
    mobile_code_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    mobile_code_updated_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_directorate_scope_keys_mobile
    ON public.directorate_scope_keys (mobile_access_code)
    WHERE mobile_access_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_directorate_scope_keys_hierarchy
    ON public.directorate_scope_keys (pool, scope_level, governorate_code, district_code);

ALTER TABLE public.directorate_scope_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS directorate_scope_keys_deny_all ON public.directorate_scope_keys;
CREATE POLICY directorate_scope_keys_deny_all ON public.directorate_scope_keys
    FOR ALL TO anon, authenticated
    USING (false)
    WITH CHECK (false);

REVOKE ALL ON TABLE public.directorate_scope_keys FROM anon, authenticated;
GRANT ALL ON TABLE public.directorate_scope_keys TO service_role;

-- ترحيل آمن للمفاتيح القديمة إن وجدت (دون أي تأثير على المفاتيح السابقة)
DO $$
BEGIN
    IF to_regclass('public.directorate_pool_keys') IS NOT NULL THEN
        INSERT INTO public.directorate_scope_keys (
            scope_key, pool, scope_level, country_code, governorate_code, district_code,
            access_pin, label, mobile_access_code, mobile_code_enabled, mobile_code_updated_at, updated_at
        )
        SELECT
            'legacy:' || k.pool,
            k.pool,
            'national',
            'IQ',
            'ALL',
            'ALL',
            UPPER(BTRIM(k.access_pin)),
            k.label,
            NULLIF(UPPER(BTRIM(COALESCE(k.mobile_access_code, ''))), ''),
            COALESCE(k.mobile_code_enabled, TRUE),
            k.mobile_code_updated_at,
            COALESCE(k.updated_at, NOW())
        FROM public.directorate_pool_keys k
        WHERE BTRIM(COALESCE(k.access_pin, '')) <> ''
        ON CONFLICT (scope_key) DO NOTHING;
    END IF;
END $$;

-- 5. دالة حساب التوقيع الرياضي المطابقة 100% لتطبيق توليد المفاتيح (Master KeyGen)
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

-- 6. دالة تفكيك وفحص مفتاح الملاك الهرمي (7 مقاطع) أو التقليدي (5 مقاطع)
-- الصيغة الهرمية: MLK-[PRI|SEC]-[GD_CODE|IQ]-[SUB_CODE|ALL]-[P1]-[P2]-[CC]
CREATE OR REPLACE FUNCTION public.parse_directorate_keygen(p_key TEXT)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    clean_key TEXT := UPPER(BTRIM(COALESCE(p_key, '')));
    parts TEXT[];
    n INTEGER;
    base_part TEXT;
    sig_part TEXT;
    v_pool TEXT;
    v_gov TEXT;
    v_dist TEXT;
    v_scope_level TEXT;
    v_scope_key TEXT;
BEGIN
    parts := STRING_TO_ARRAY(clean_key, '-');
    n := COALESCE(ARRAY_LENGTH(parts, 1), 0);

    IF n NOT IN (5, 7) THEN
        RETURN jsonb_build_object('valid', FALSE);
    END IF;

    IF parts[1] <> 'MLK' OR parts[2] NOT IN ('PRI', 'SEC') THEN
        RETURN jsonb_build_object('valid', FALSE);
    END IF;

    sig_part := parts[n];
    IF CHAR_LENGTH(sig_part) <> 2 THEN
        RETURN jsonb_build_object('valid', FALSE);
    END IF;

    base_part := ARRAY_TO_STRING(parts[1:(n - 1)], '-');
    IF public.compute_keygen_checksum(base_part) <> sig_part THEN
        RETURN jsonb_build_object('valid', FALSE);
    END IF;

    v_pool := CASE WHEN parts[2] = 'PRI' THEN 'primary' ELSE 'secondary' END;

    IF n = 5 THEN
        RETURN jsonb_build_object(
            'valid', TRUE,
            'pool', v_pool,
            'scope_level', 'national',
            'country_code', 'IQ',
            'governorate_code', 'ALL',
            'district_code', 'ALL',
            'scope_key', 'legacy:' || v_pool
        );
    END IF;

    v_gov := parts[3];
    v_dist := parts[4];

    IF v_gov = 'IQ' OR v_gov = 'ALL' THEN
        v_scope_level := 'national';
        v_gov := 'ALL';
        v_dist := 'ALL';
    ELSIF v_dist = 'ALL' THEN
        v_scope_level := 'governorate';
    ELSE
        v_scope_level := 'district';
    END IF;

    v_scope_key := v_pool || ':IQ:' || v_gov || ':' || v_dist;

    RETURN jsonb_build_object(
        'valid', TRUE,
        'pool', v_pool,
        'scope_level', v_scope_level,
        'country_code', 'IQ',
        'governorate_code', v_gov,
        'district_code', v_dist,
        'scope_key', v_scope_key
    );
END;
$$;

-- دالة بناء التسمية العربية الرسمية للنطاق ديناميكياً من جدول org_units
CREATE OR REPLACE FUNCTION public.resolve_scope_label_ar(
    p_pool TEXT,
    p_scope_level TEXT,
    p_governorate_code TEXT,
    p_district_code TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    pool_prefix TEXT := CASE WHEN p_pool = 'primary' THEN 'الملاك الابتدائي' ELSE 'الملاك الثانوي الموحد' END;
    gov_ar TEXT := NULL;
    dist_ar TEXT := NULL;
BEGIN
    IF p_scope_level = 'national' OR COALESCE(p_governorate_code, 'ALL') = 'ALL' THEN
        RETURN pool_prefix || ' — وزارة التربية (جميع المحافظات)';
    END IF;

    SELECT u.name_ar INTO gov_ar FROM public.org_units u WHERE u.code = p_governorate_code LIMIT 1;
    gov_ar := COALESCE(gov_ar, 'مديرية (' || p_governorate_code || ')');

    IF p_scope_level = 'governorate' OR COALESCE(p_district_code, 'ALL') = 'ALL' THEN
        RETURN pool_prefix || ' — ' || gov_ar || ' (كافة المديريات الفرعية)';
    END IF;

    SELECT u.name_ar INTO dist_ar
    FROM public.org_units u
    WHERE u.code = p_governorate_code || '-' || p_district_code
       OR (u.parent_code = p_governorate_code AND u.short_code = p_district_code)
    LIMIT 1;

    dist_ar := COALESCE(dist_ar, 'مديرية فرعية (' || p_district_code || ')');
    RETURN pool_prefix || ' — ' || dist_ar || ' / ' || gov_ar;
END;
$$;

-- 7. دالة توليد كود فريق الهواتف متعدد الأجهزة الموروث منه نفس النطاق
CREATE OR REPLACE FUNCTION public.generate_scoped_mobile_code(
    p_pool TEXT,
    p_governorate_code TEXT DEFAULT 'ALL',
    p_district_code TEXT DEFAULT 'ALL'
)
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
    prefix TEXT := CASE WHEN p_pool = 'primary' THEN 'DIR-PRI' ELSE 'DIR-SEC' END;
    gov_seg TEXT := CASE WHEN COALESCE(p_governorate_code, 'ALL') = 'ALL' THEN 'IQ' ELSE UPPER(BTRIM(p_governorate_code)) END;
    dist_seg TEXT := CASE WHEN COALESCE(p_district_code, 'ALL') = 'ALL' THEN 'ALL' ELSE UPPER(BTRIM(p_district_code)) END;
    rnd_num TEXT := LPAD((FLOOR(RANDOM() * 9000) + 1000)::INT::TEXT, 4, '0');
    rnd_hex TEXT := UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 4));
    base_str TEXT;
    chk TEXT;
BEGIN
    base_str := prefix || '-' || gov_seg || '-' || dist_seg || '-' || rnd_num || '-' || rnd_hex;
    chk := public.compute_keygen_checksum(base_str);
    RETURN base_str || '-' || chk;
END;
$$;

-- 8. دالة إدارة كود ربط الهواتف من بوابة الملاك في سطح المكتب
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
    parsed JSONB;
    v_pool TEXT;
    v_scope_level TEXT;
    v_gov TEXT;
    v_dist TEXT;
    v_scope_key TEXT;
    v_label TEXT;
    pinned_key TEXT := NULL;
    cur_mobile_code TEXT := NULL;
    cur_enabled BOOLEAN := TRUE;
    cur_updated TIMESTAMPTZ := NULL;
BEGIN
    parsed := public.parse_directorate_keygen(clean_key);
    IF COALESCE((parsed->>'valid')::BOOLEAN, FALSE) = FALSE THEN
        RETURN jsonb_build_object(
            'authorized', FALSE,
            'message', 'لا يمكن إدارة كود الهواتف إلا بمفتاح الملاك الرئيسي المعتمد (MLK-PRI أو MLK-SEC).'
        );
    END IF;

    v_pool := parsed->>'pool';
    v_scope_level := parsed->>'scope_level';
    v_gov := parsed->>'governorate_code';
    v_dist := parsed->>'district_code';
    v_scope_key := parsed->>'scope_key';
    v_label := public.resolve_scope_label_ar(v_pool, v_scope_level, v_gov, v_dist);

    SELECT UPPER(BTRIM(k.access_pin)), k.mobile_access_code, COALESCE(k.mobile_code_enabled, TRUE), k.mobile_code_updated_at
    INTO pinned_key, cur_mobile_code, cur_enabled, cur_updated
    FROM public.directorate_scope_keys k
    WHERE k.scope_key = v_scope_key
    LIMIT 1;

    IF pinned_key IS NULL OR pinned_key = '' THEN
        cur_mobile_code := public.generate_scoped_mobile_code(v_pool, v_gov, v_dist);
        cur_enabled := TRUE;
        cur_updated := NOW();
        INSERT INTO public.directorate_scope_keys (
            scope_key, pool, scope_level, country_code, governorate_code, district_code,
            access_pin, label, mobile_access_code, mobile_code_enabled, mobile_code_updated_at, updated_at
        )
        VALUES (
            v_scope_key, v_pool, v_scope_level, 'IQ', v_gov, v_dist,
            clean_key, v_label, cur_mobile_code, TRUE, cur_updated, NOW()
        )
        ON CONFLICT (scope_key) DO UPDATE
            SET access_pin = EXCLUDED.access_pin,
                label = EXCLUDED.label,
                mobile_access_code = EXCLUDED.mobile_access_code,
                mobile_code_enabled = TRUE,
                mobile_code_updated_at = NOW(),
                updated_at = NOW();
    ELSIF pinned_key <> clean_key THEN
        RETURN jsonb_build_object(
            'authorized', FALSE,
            'message', 'مفتاح الملاك الرئيسي غير مطابق للمفتاح المثبّت لهذا النطاق في السحابة.'
        );
    ELSE
        IF cur_mobile_code IS NULL OR BTRIM(cur_mobile_code) = '' OR clean_action = 'rotate' THEN
            cur_mobile_code := public.generate_scoped_mobile_code(v_pool, v_gov, v_dist);
            cur_enabled := TRUE;
            cur_updated := NOW();
            UPDATE public.directorate_scope_keys
            SET mobile_access_code = cur_mobile_code,
                mobile_code_enabled = TRUE,
                mobile_code_updated_at = cur_updated,
                updated_at = NOW()
            WHERE scope_key = v_scope_key;
        ELSIF clean_action = 'disable' THEN
            cur_enabled := FALSE;
            cur_updated := NOW();
            UPDATE public.directorate_scope_keys
            SET mobile_code_enabled = FALSE,
                mobile_code_updated_at = cur_updated,
                updated_at = NOW()
            WHERE scope_key = v_scope_key;
        ELSIF clean_action = 'enable' THEN
            cur_enabled := TRUE;
            cur_updated := NOW();
            UPDATE public.directorate_scope_keys
            SET mobile_code_enabled = TRUE,
                mobile_code_updated_at = cur_updated,
                updated_at = NOW()
            WHERE scope_key = v_scope_key;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'authorized', TRUE,
        'pool', v_pool,
        'scope_level', v_scope_level,
        'country_code', 'IQ',
        'governorate_code', v_gov,
        'district_code', v_dist,
        'label', v_label,
        'mobile_access_code', cur_mobile_code,
        'mobile_code_enabled', cur_enabled,
        'mobile_code_updated_at', cur_updated
    );
END;
$$;

-- 9. دالة بوابة الملاك السحابية الآمنة للقراءة فقط (معزولة حسب المديرية الفرعية أو المديرية العامة أو البلد)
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
    parsed JSONB;
    v_pool TEXT := NULL;
    v_scope_level TEXT := 'national';
    v_gov TEXT := 'ALL';
    v_dist TEXT := 'ALL';
    v_scope_key TEXT := NULL;
    pinned_key TEXT := NULL;
    matched_label TEXT := NULL;
    access_mode TEXT := 'master';
    mobile_enabled BOOLEAN := TRUE;
    schools_json JSONB := '[]'::jsonb;
BEGIN
    IF clean_key = '' THEN
        RETURN jsonb_build_object(
            'authorized', FALSE,
            'message', 'يرجى إدخال كود ربط بوابة الملاك (DIR-...) أو مفتاح الملاك الرسمي (MLK-...).'
        );
    END IF;

    IF clean_key LIKE 'DIR-PRI-%' OR clean_key LIKE 'DIR-SEC-%' THEN
        access_mode := 'mobile_team';
        SELECT k.pool, k.scope_level, k.governorate_code, k.district_code, k.label, COALESCE(k.mobile_code_enabled, TRUE)
        INTO v_pool, v_scope_level, v_gov, v_dist, matched_label, mobile_enabled
        FROM public.directorate_scope_keys k
        WHERE UPPER(BTRIM(COALESCE(k.mobile_access_code, ''))) = clean_key
        LIMIT 1;

        IF v_pool IS NULL THEN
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
        access_mode := 'master';
        parsed := public.parse_directorate_keygen(clean_key);
        IF COALESCE((parsed->>'valid')::BOOLEAN, FALSE) = FALSE THEN
            RETURN jsonb_build_object(
                'authorized', FALSE,
                'message', 'الرمز غير صالح. أدخل كود الهواتف الصادر من بوابة الملاك (DIR-...) أو مفتاح الملاك الرسمي (MLK-...).'
            );
        END IF;

        v_pool := parsed->>'pool';
        v_scope_level := parsed->>'scope_level';
        v_gov := parsed->>'governorate_code';
        v_dist := parsed->>'district_code';
        v_scope_key := parsed->>'scope_key';
        matched_label := public.resolve_scope_label_ar(v_pool, v_scope_level, v_gov, v_dist);

        SELECT UPPER(BTRIM(k.access_pin))
        INTO pinned_key
        FROM public.directorate_scope_keys k
        WHERE k.scope_key = v_scope_key
        LIMIT 1;

        IF pinned_key IS NULL OR pinned_key = '' THEN
            INSERT INTO public.directorate_scope_keys (
                scope_key, pool, scope_level, country_code, governorate_code, district_code,
                access_pin, label, mobile_access_code, mobile_code_enabled, mobile_code_updated_at, updated_at
            )
            VALUES (
                v_scope_key, v_pool, v_scope_level, 'IQ', v_gov, v_dist,
                clean_key, matched_label, public.generate_scoped_mobile_code(v_pool, v_gov, v_dist), TRUE, NOW(), NOW()
            )
            ON CONFLICT (scope_key) DO UPDATE
                SET access_pin = EXCLUDED.access_pin,
                    label = EXCLUDED.label,
                    updated_at = NOW();
        ELSIF pinned_key <> clean_key THEN
            RETURN jsonb_build_object(
                'authorized', FALSE,
                'message', 'تم رفض الدخول: يوجد مفتاح ثابت آخر معتمد لهذا النطاق الإداري في السحابة.'
            );
        END IF;
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'school_id', s.id,
            'school_name', s.name,
            'country_code', COALESCE(s.country_code, 'IQ'),
            'governorate_code', COALESCE(s.governorate_code, UPPER(BTRIM(COALESCE(s.config->>'governorateCode', s.config->>'governorate_code', ''))), ''),
            'district_code', COALESCE(s.district_code, UPPER(BTRIM(COALESCE(s.config->>'districtCode', s.config->>'district_code', ''))), ''),
            'directorate', COALESCE(
                (SELECT u.name_ar FROM public.org_units u WHERE u.code = COALESCE(s.governorate_code, '') LIMIT 1),
                s.governorate_name,
                s.config->'staffing_snapshot'->>'directorate',
                s.config->>'directorate_name',
                s.config->>'directorateName',
                ''
            ),
            'district', COALESCE(
                (SELECT u.name_ar FROM public.org_units u WHERE u.code = COALESCE(s.governorate_code, '') || '-' || COALESCE(s.district_code, '') LIMIT 1),
                s.district_name,
                s.config->'staffing_snapshot'->>'district',
                s.config->>'section_name',
                s.config->>'sectionName',
                ''
            ),
            'org_verified', COALESCE(s.org_verified, FALSE),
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
        ORDER BY COALESCE(s.governorate_code, ''), COALESCE(s.district_code, ''), s.name ASC
    ), '[]'::jsonb)
    INTO schools_json
    FROM public.schools s
    WHERE s.id NOT LIKE 'SCH-LOCAL-%'
      AND s.id <> 'school_01'
      AND (
        (s.config ? 'staffing_snapshot' AND COALESCE(s.config->'staffing_snapshot'->>'tier', '') = v_pool)
        OR (
            NOT (s.config ? 'staffing_snapshot')
            AND (
                (v_pool = 'primary' AND s.name LIKE '%ابتدائ%')
                OR (v_pool = 'secondary' AND s.name NOT LIKE '%ابتدائ%')
            )
        )
      )
      AND (
        v_scope_level = 'national'
        OR (
            v_scope_level = 'governorate'
            AND UPPER(COALESCE(s.governorate_code, s.config->>'governorateCode', s.config->>'governorate_code', '')) = v_gov
        )
        OR (
            v_scope_level = 'district'
            AND UPPER(COALESCE(s.governorate_code, s.config->>'governorateCode', s.config->>'governorate_code', '')) = v_gov
            AND UPPER(COALESCE(s.district_code, s.config->>'districtCode', s.config->>'district_code', '')) = v_dist
        )
      );

    RETURN jsonb_build_object(
        'authorized', TRUE,
        'pool', v_pool,
        'scope_level', v_scope_level,
        'country_code', 'IQ',
        'governorate_code', v_gov,
        'district_code', v_dist,
        'label', matched_label,
        'access_mode', access_mode,
        'fetched_at', NOW(),
        'schools', schools_json
    );
END;
$$;

-- 10. دالة ختم وتثبيت الانتماء الإداري للمدرسة بناءً على كود المزوّد الرسمي
CREATE OR REPLACE FUNCTION public.stamp_school_org_hierarchy(
    p_school_id TEXT,
    p_license_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_school TEXT := BTRIM(COALESCE(p_school_id, ''));
    clean_key TEXT := UPPER(BTRIM(COALESCE(p_license_key, '')));
    parts TEXT[];
    n INTEGER;
    base_part TEXT;
    sig_part TEXT;
    v_gov TEXT;
    v_dist TEXT;
    v_gov_name TEXT;
    v_dist_name TEXT;
BEGIN
    IF clean_school = '' OR clean_school = 'school_01' THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'معرف المدرسة غير صالح.');
    END IF;

    parts := STRING_TO_ARRAY(clean_key, '-');
    n := COALESCE(ARRAY_LENGTH(parts, 1), 0);

    IF n <> 7 OR parts[1] <> 'BOSS' OR parts[2] <> 'L1' THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'الكود لا يحتوي على ختم إداري هرمي (صيغة تقليدية).');
    END IF;

    sig_part := parts[7];
    base_part := ARRAY_TO_STRING(parts[1:6], '-');
    IF public.compute_keygen_checksum(base_part) <> sig_part THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'التوقيع الرياضي للترخيص غير صالح.');
    END IF;

    v_gov := parts[3];
    v_dist := parts[4];

    SELECT u.name_ar INTO v_gov_name FROM public.org_units u WHERE u.code = v_gov LIMIT 1;
    SELECT u.name_ar INTO v_dist_name
    FROM public.org_units u
    WHERE u.code = v_gov || '-' || v_dist OR (u.parent_code = v_gov AND u.short_code = v_dist)
    LIMIT 1;

    UPDATE public.schools
    SET
        country_code = 'IQ',
        governorate_code = v_gov,
        district_code = v_dist,
        governorate_name = COALESCE(v_gov_name, governorate_name, v_gov),
        district_name = COALESCE(v_dist_name, district_name, v_dist),
        license_key_stamp = clean_key,
        org_verified = TRUE
    WHERE id = clean_school;

    RETURN jsonb_build_object(
        'success', TRUE,
        'country_code', 'IQ',
        'governorate_code', v_gov,
        'district_code', v_dist,
        'governorate_name', COALESCE(v_gov_name, v_gov),
        'district_name', COALESCE(v_dist_name, v_dist)
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_sub_directorate(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_directorate_staffing(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manage_directorate_mobile_code(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stamp_school_org_hierarchy(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parse_directorate_keygen(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_scope_label_ar(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
