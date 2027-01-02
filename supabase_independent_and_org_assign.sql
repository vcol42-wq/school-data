-- ==============================================================================
-- ملحق المستقلين السحابيين (مدارس أهلية/مستقلة + أستاذ مستقل + طالب مستقل)
-- + ربط المدارس السابقة بالمحافظة والمديرية الفرعية بضغطة زر من مولّد الأكواد
-- آمن 100% للتنفيذ على قاعدة البيانات الحية (Idempotent)
-- طريقة التشغيل: Supabase Dashboard -> SQL Editor -> New Query -> لصق -> Run
-- ==============================================================================

-- 1. تمييز المدارس الأهلية / المستقلة لعزلها عن الملاك الحكومي
ALTER TABLE public.schools
    ADD COLUMN IF NOT EXISTS is_independent BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_schools_is_independent
    ON public.schools (is_independent)
    WHERE is_independent = TRUE;

-- 2. جدول مساحات العمل السحابية للمستقلين (أستاذ مستقل TCH-IND / طالب مستقل STD-IND)
CREATE TABLE IF NOT EXISTS public.independent_workspaces (
    workspace_key TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('teacher', 'student')),
    display_name TEXT NOT NULL DEFAULT '',
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.independent_workspaces ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS independent_workspaces_deny_all ON public.independent_workspaces;
CREATE POLICY independent_workspaces_deny_all ON public.independent_workspaces
    FOR ALL TO anon, authenticated
    USING (false)
    WITH CHECK (false);

REVOKE ALL ON TABLE public.independent_workspaces FROM anon, authenticated;
GRANT ALL ON TABLE public.independent_workspaces TO service_role;

-- 3. دالة مزامنة مساحة الأستاذ المستقل أو الطالب المستقل السحابية (مشفّرة بتوقيع الكود)
CREATE OR REPLACE FUNCTION public.sync_independent_workspace(
    p_license_key TEXT,
    p_action TEXT DEFAULT 'pull',
    p_display_name TEXT DEFAULT '',
    p_payload JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_key TEXT := UPPER(BTRIM(COALESCE(p_license_key, '')));
    clean_action TEXT := LOWER(BTRIM(COALESCE(p_action, 'pull')));
    parts TEXT[];
    n INTEGER;
    base_part TEXT;
    sig_part TEXT;
    v_role TEXT := NULL;
    rec RECORD;
BEGIN
    parts := STRING_TO_ARRAY(clean_key, '-');
    n := COALESCE(ARRAY_LENGTH(parts, 1), 0);

    IF n < 4 THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'صيغة كود المستقل السحابي غير صالحة.');
    END IF;

    IF parts[1] = 'TCH' AND parts[2] = 'IND' THEN
        v_role := 'teacher';
    ELSIF parts[1] = 'STD' AND parts[2] = 'IND' THEN
        v_role := 'student';
    ELSE
        RETURN jsonb_build_object('ok', FALSE, 'error', 'الكود ليس كود أستاذ مستقل (TCH-IND) أو طالب مستقل (STD-IND).');
    END IF;

    sig_part := parts[n];
    base_part := ARRAY_TO_STRING(parts[1:(n - 1)], '-');
    IF CHAR_LENGTH(sig_part) <> 2 OR public.compute_keygen_checksum(base_part) <> sig_part THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'التوقيع الرياضي للكود غير صحيح.');
    END IF;

    IF clean_action = 'push' THEN
        INSERT INTO public.independent_workspaces (workspace_key, role, display_name, payload, updated_at)
        VALUES (
            clean_key,
            v_role,
            COALESCE(NULLIF(BTRIM(p_display_name), ''), CASE WHEN v_role = 'teacher' THEN 'أستاذ مستقل' ELSE 'طالب مستقل' END),
            COALESCE(p_payload, '{}'::jsonb),
            NOW()
        )
        ON CONFLICT (workspace_key) DO UPDATE
            SET display_name = COALESCE(NULLIF(BTRIM(EXCLUDED.display_name), ''), public.independent_workspaces.display_name),
                payload = COALESCE(EXCLUDED.payload, public.independent_workspaces.payload),
                updated_at = NOW();

        RETURN jsonb_build_object(
            'ok', TRUE,
            'role', v_role,
            'workspace_key', clean_key,
            'updated_at', NOW(),
            'message', 'تمت مزامنة وحفظ مساحة العمل السحابية بنجاح ✓'
        );
    END IF;

    SELECT workspace_key, role, display_name, payload, updated_at
    INTO rec
    FROM public.independent_workspaces
    WHERE workspace_key = clean_key
    LIMIT 1;

    IF rec.workspace_key IS NULL THEN
        INSERT INTO public.independent_workspaces (workspace_key, role, display_name, payload, updated_at)
        VALUES (
            clean_key,
            v_role,
            COALESCE(NULLIF(BTRIM(p_display_name), ''), CASE WHEN v_role = 'teacher' THEN 'أستاذ مستقل' ELSE 'طالب مستقل' END),
            '{}'::jsonb,
            NOW()
        )
        RETURNING workspace_key, role, display_name, payload, updated_at INTO rec;
    END IF;

    RETURN jsonb_build_object(
        'ok', TRUE,
        'role', rec.role,
        'workspace_key', rec.workspace_key,
        'display_name', rec.display_name,
        'payload', COALESCE(rec.payload, '{}'::jsonb),
        'updated_at', rec.updated_at
    );
END;
$$;

-- 4. تحديث قائمة المدارس في مولّد الأكواد لتعرض حالة تصنيف المديرية والمدرسة الأهلية/المستقلة
CREATE OR REPLACE FUNCTION public.admin_list_licensed_schools(
    p_admin_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    expected_secret TEXT := '';
    schools_json JSONB := '[]'::jsonb;
BEGIN
    SELECT secret_value INTO expected_secret
    FROM public.app_owner_secrets
    WHERE secret_key = 'owner_control_pin'
    LIMIT 1;

    IF COALESCE(BTRIM(p_admin_secret), '') = '' OR BTRIM(p_admin_secret) <> expected_secret THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'رمز المالك السري غير صحيح');
    END IF;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', s.id,
                'name', COALESCE(NULLIF(BTRIM(s.name), ''), NULLIF(BTRIM(s.config->>'schoolName'), ''), s.id),
                'manager_name', COALESCE(NULLIF(BTRIM(s.config->>'managerName'), ''), 'غير محدد'),
                'school_stage', COALESCE(NULLIF(BTRIM(s.config->>'schoolStage'), ''), ''),
                'cloud_paused', LOWER(COALESCE(s.config->>'cloud_paused', s.config->>'is_suspended', 'false')) IN ('true', '1', 'yes'),
                'cloud_pause_reason', COALESCE(s.config->>'cloud_pause_reason', ''),
                'admin_notice', COALESCE(s.config->>'admin_notice', ''),
                'subscription_expires_at', COALESCE(s.config->>'subscription_expires_at', ''),
                'auto_pause_on_expiry', LOWER(COALESCE(s.config->>'auto_pause_on_expiry', 'false')) IN ('true', '1', 'yes'),
                'governorate_code', COALESCE(s.governorate_code, ''),
                'district_code', COALESCE(s.district_code, ''),
                'governorate_name', COALESCE(s.governorate_name, ''),
                'district_name', COALESCE(s.district_name, ''),
                'org_verified', COALESCE(s.org_verified, FALSE),
                'is_independent', COALESCE(s.is_independent, FALSE)
            )
            ORDER BY COALESCE(s.name, s.id) ASC
        ),
        '[]'::jsonb
    )
    INTO schools_json
    FROM public.schools s
    WHERE s.id IS NOT NULL
      AND BTRIM(s.id) <> ''
      AND s.id <> 'school_01'
      AND s.id NOT LIKE 'SCH-LOCAL-%';

    RETURN jsonb_build_object('ok', TRUE, 'schools', schools_json);
END;
$$;

-- 5. دالة ربط وتصنيف أي مدرسة سابقة بمديريتها (أو كمدرسة أهلية/مستقلة) لمرة واحدة بدون تغيير كودها!
CREATE OR REPLACE FUNCTION public.admin_assign_school_org(
    p_admin_secret TEXT,
    p_school_id TEXT,
    p_general_directorate_code TEXT DEFAULT '',
    p_sub_directorate_code TEXT DEFAULT '',
    p_is_independent BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    expected_secret TEXT := '';
    clean_school TEXT := BTRIM(COALESCE(p_school_id, ''));
    v_gd TEXT := UPPER(BTRIM(COALESCE(p_general_directorate_code, '')));
    v_sub TEXT := UPPER(BTRIM(COALESCE(p_sub_directorate_code, '')));
    v_gd_name TEXT := '';
    v_sub_name TEXT := '';
    affected_rows INTEGER := 0;
BEGIN
    SELECT secret_value INTO expected_secret
    FROM public.app_owner_secrets
    WHERE secret_key = 'owner_control_pin'
    LIMIT 1;

    IF COALESCE(BTRIM(p_admin_secret), '') = '' OR BTRIM(p_admin_secret) <> expected_secret THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'رمز المالك السري غير صحيح');
    END IF;

    IF clean_school = '' THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'معرف المدرسة مطلوب');
    END IF;

    IF v_gd <> '' AND v_gd <> 'IQ' THEN
        SELECT COALESCE(u.name_ar, v_gd) INTO v_gd_name FROM public.org_units u WHERE u.code = v_gd LIMIT 1;
    END IF;

    IF p_is_independent THEN
        v_sub := 'IND';
        v_sub_name := 'مدرسة أهلية / مستقلة';
    ELSIF v_gd <> '' AND v_sub <> '' THEN
        SELECT COALESCE(u.name_ar, v_sub) INTO v_sub_name
        FROM public.org_units u
        WHERE u.code = v_gd || '-' || v_sub OR (u.parent_code = v_gd AND u.short_code = v_sub)
        LIMIT 1;
    END IF;

    UPDATE public.schools
    SET
        country_code = 'IQ',
        governorate_code = NULLIF(v_gd, ''),
        district_code = NULLIF(v_sub, ''),
        governorate_name = COALESCE(NULLIF(v_gd_name, ''), governorate_name),
        district_name = COALESCE(NULLIF(v_sub_name, ''), district_name),
        is_independent = COALESCE(p_is_independent, FALSE),
        org_verified = TRUE,
        config = COALESCE(config, '{}'::jsonb) || jsonb_build_object(
            'governorateCode', v_gd,
            'districtCode', v_sub,
            'isIndependentSchool', COALESCE(p_is_independent, FALSE),
            'orgVerified', TRUE
        )
    WHERE id = clean_school;

    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows = 0 THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'لم يتم العثور على المدرسة في السحابة');
    END IF;

    RETURN jsonb_build_object(
        'ok', TRUE,
        'message', CASE WHEN p_is_independent THEN 'تم تصنيف المدرسة كمدرسة أهلية / مستقلة معزولة عن الملاك الحكومي ✓'
                        ELSE 'تم ربط المدرسة بـ (' || COALESCE(NULLIF(v_gd_name, ''), v_gd) || ' — ' || COALESCE(NULLIF(v_sub_name, ''), v_sub) || ') بنجاح ✓' END,
        'governorate_code', v_gd,
        'district_code', v_sub,
        'governorate_name', v_gd_name,
        'district_name', v_sub_name,
        'is_independent', COALESCE(p_is_independent, FALSE)
    );
END;
$$;

-- 6. ترقية دالة ختم المدرسة لتدعم أيضاً أكواد المدارس الأهلية / المستقلة (BOSS-IND-<GD>-XXXX-XXXX-CC)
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
    v_is_ind BOOLEAN := FALSE;
BEGIN
    IF clean_school = '' OR clean_school = 'school_01' THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'معرف المدرسة غير صالح.');
    END IF;

    parts := STRING_TO_ARRAY(clean_key, '-');
    n := COALESCE(ARRAY_LENGTH(parts, 1), 0);

    IF n < 5 OR parts[1] <> 'BOSS' THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'الكود ليس ترخيص مدرسة.');
    END IF;

    sig_part := parts[n];
    base_part := ARRAY_TO_STRING(parts[1:(n - 1)], '-');
    IF public.compute_keygen_checksum(base_part) <> sig_part THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'التوقيع الرياضي للترخيص غير صالح.');
    END IF;

    IF parts[2] = 'IND' THEN
        v_is_ind := TRUE;
        v_gov := CASE WHEN n >= 6 AND parts[3] <> 'IQ' THEN parts[3] ELSE '' END;
        v_dist := 'IND';
        v_dist_name := 'مدرسة أهلية / مستقلة';
        IF v_gov <> '' THEN
            SELECT u.name_ar INTO v_gov_name FROM public.org_units u WHERE u.code = v_gov LIMIT 1;
        END IF;
    ELSIF n = 7 AND parts[2] = 'L1' THEN
        v_gov := parts[3];
        v_dist := parts[4];
        SELECT u.name_ar INTO v_gov_name FROM public.org_units u WHERE u.code = v_gov LIMIT 1;
        SELECT u.name_ar INTO v_dist_name
        FROM public.org_units u
        WHERE u.code = v_gov || '-' || v_dist OR (u.parent_code = v_gov AND u.short_code = v_dist)
        LIMIT 1;
    ELSE
        RETURN jsonb_build_object('success', FALSE, 'message', 'صيغة تقليدية بدون ختم هرمي.');
    END IF;

    UPDATE public.schools
    SET
        country_code = 'IQ',
        governorate_code = NULLIF(v_gov, ''),
        district_code = NULLIF(v_dist, ''),
        governorate_name = COALESCE(NULLIF(v_gov_name, ''), governorate_name, v_gov),
        district_name = COALESCE(NULLIF(v_dist_name, ''), district_name, v_dist),
        license_key_stamp = clean_key,
        is_independent = v_is_ind,
        org_verified = TRUE
    WHERE id = clean_school;

    RETURN jsonb_build_object(
        'success', TRUE,
        'country_code', 'IQ',
        'governorate_code', v_gov,
        'district_code', v_dist,
        'governorate_name', COALESCE(v_gov_name, v_gov),
        'district_name', COALESCE(v_dist_name, v_dist),
        'is_independent', v_is_ind
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_independent_workspace(TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_licensed_schools(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_assign_school_org(TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.stamp_school_org_hierarchy(TEXT, TEXT) TO anon, authenticated;
