-- ==============================================================================
-- نظام التحكم عن بُعد في السحابة + لوحة إدارة المدارس من تطبيق مولّد الأكواد (KeyGen v2.3)
-- آمن 100% للتنفيذ على قاعدة البيانات الحية (لا يحذف أي بيانات)
-- المبدأ الإنساني: التفعيل المحدود غير إلزامي افتراضياً (ينبّه فقط دون إيقاف أثناء الامتحانات إلا بقرارك الصريح)
-- ==============================================================================

ALTER TABLE public.desktop_licenses ADD COLUMN IF NOT EXISTS is_revoked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.desktop_licenses ADD COLUMN IF NOT EXISTS revoke_reason TEXT;

-- 1) جدول التحكم العام (مقروء بواسطة دالة check_app_access_status)
CREATE TABLE IF NOT EXISTS public.app_remote_control (
    control_key TEXT PRIMARY KEY,
    control_value TEXT NOT NULL,
    description TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.app_remote_control ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS app_remote_control_read_policy ON public.app_remote_control;
CREATE POLICY app_remote_control_read_policy ON public.app_remote_control
    FOR SELECT TO anon, authenticated USING (true);

REVOKE ALL ON TABLE public.app_remote_control FROM anon, authenticated;
GRANT SELECT ON TABLE public.app_remote_control TO anon, authenticated;
GRANT ALL ON TABLE public.app_remote_control TO service_role;

INSERT INTO public.app_remote_control (control_key, control_value, description)
VALUES
    ('emergency_kill_switch', 'false', 'ضع true لإيقاف التطبيق بالكامل فوراً عند الطوارئ الأمنية أو الاختراق فقط'),
    ('emergency_kill_message', 'تم إيقاف الخدمة مؤقتاً لإجراء صيانة أمنية طارئة. يرجى التواصل مع المطوّر.', 'رسالة الإيقاف الطارئ الشامل'),
    ('renewal_url', '', 'رابط صفحة التجديد الإلكتروني (اختياري)')
ON CONFLICT (control_key) DO NOTHING;

-- 2) جدول أسرار المالك الخاص (معزول كلياً — لا يمكن لـ anon قراءته أو التعديل عليه)
CREATE TABLE IF NOT EXISTS public.app_owner_secrets (
    secret_key TEXT PRIMARY KEY,
    secret_value TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.app_owner_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.app_owner_secrets FROM anon, authenticated;
GRANT ALL ON TABLE public.app_owner_secrets TO service_role;

INSERT INTO public.app_owner_secrets (secret_key, secret_value)
VALUES ('owner_control_pin', 'TP-OWNER-2026')
ON CONFLICT (secret_key) DO NOTHING;

-- 3) دالة فحص حالة الوصول والربط السحابي (يستدعيها سطح المكتب والأندرويد عند الفتح)
CREATE OR REPLACE FUNCTION public.check_app_access_status(
    p_school_id TEXT DEFAULT '',
    p_license_key TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_school_id TEXT := BTRIM(COALESCE(p_school_id, ''));
    clean_license TEXT := UPPER(BTRIM(COALESCE(p_license_key, '')));
    kill_val TEXT := 'false';
    kill_msg TEXT := '';
    renewal_link TEXT := '';
    school_cfg JSONB := NULL;
    lic_revoked BOOLEAN := FALSE;
    lic_reason TEXT := NULL;
    is_cloud_paused BOOLEAN := FALSE;
    auto_pause_flag BOOLEAN := FALSE;
    pause_msg TEXT := '';
    admin_notice TEXT := '';
    exp_text TEXT := '';
    exp_date DATE := NULL;
    days_left INTEGER := NULL;
BEGIN
    SELECT COALESCE(BTRIM(control_value), '') INTO renewal_link
    FROM public.app_remote_control
    WHERE control_key = 'renewal_url'
    LIMIT 1;

    -- أ) إيقاف طارئ أمني شامل للتطبيق بالكامل (عند الاختراق أو الطوارئ القصوى فقط)
    SELECT LOWER(BTRIM(control_value)) INTO kill_val
    FROM public.app_remote_control
    WHERE control_key = 'emergency_kill_switch'
    LIMIT 1;

    IF kill_val IN ('true', '1', 'yes', 'on') THEN
        SELECT COALESCE(NULLIF(BTRIM(control_value), ''), 'تم إيقاف التطبيق مؤقتاً لأمر طارئ. يرجى التواصل مع المطوّر.')
        INTO kill_msg
        FROM public.app_remote_control
        WHERE control_key = 'emergency_kill_message'
        LIMIT 1;

        RETURN jsonb_build_object(
            'blocked', TRUE,
            'scope', 'global_emergency',
            'reason', kill_msg,
            'cloud_paused', TRUE,
            'notice_type', 'cloud_paused',
            'cloud_notice', kill_msg,
            'days_remaining', NULL,
            'renewal_url', renewal_link,
            'checked_at', NOW()
        );
    END IF;

    -- ب) سحب مفتاح ترخيص محدد (انتهاك جسيم)
    IF clean_license <> '' THEN
        SELECT COALESCE(dl.is_revoked, FALSE), dl.revoke_reason
        INTO lic_revoked, lic_reason
        FROM public.desktop_licenses dl
        WHERE UPPER(BTRIM(dl.license_key)) = clean_license
        LIMIT 1;

        IF lic_revoked = TRUE THEN
            RETURN jsonb_build_object(
                'blocked', TRUE,
                'scope', 'license_revoked',
                'reason', COALESCE(NULLIF(BTRIM(lic_reason), ''), 'تم إيقاف ترخيص هذه النسخة من قبل الإدارة الفنية.'),
                'cloud_paused', TRUE,
                'notice_type', 'cloud_paused',
                'cloud_notice', COALESCE(NULLIF(BTRIM(lic_reason), ''), 'تم إيقاف ترخيص هذه النسخة.'),
                'days_remaining', NULL,
                'renewal_url', renewal_link,
                'checked_at', NOW()
            );
        END IF;
    END IF;

    -- ج) فحص اشتراك المدرسة (إيقاف الربط السحابي فقط عند اختياره، أو تنبيه غير إلزامي لعدم إرباك الامتحانات)
    IF clean_school_id <> '' AND clean_school_id <> 'school_01' AND clean_school_id NOT LIKE 'SCH-LOCAL-%' THEN
        SELECT s.config INTO school_cfg
        FROM public.schools s
        WHERE s.id = clean_school_id
        LIMIT 1;

        IF school_cfg IS NOT NULL THEN
            -- فحص الإيقاف الصريح للربط السحابي من المالك
            IF LOWER(COALESCE(school_cfg->>'cloud_paused', school_cfg->>'is_suspended', 'false')) IN ('true', '1', 'yes') THEN
                is_cloud_paused := TRUE;
                pause_msg := COALESCE(
                    NULLIF(BTRIM(school_cfg->>'cloud_pause_reason'), ''),
                    NULLIF(BTRIM(school_cfg->>'suspend_reason'), ''),
                    'توقف الربط السحابي بسبب انتهاء التفعيل. جميع بياناتك وأدوات سطح المكتب تعمل محلياً بشكل طبيعي، وبإمكانك إعادة تفعيل الربط السحابي عبر قناة الواتساب.'
                );
            END IF;

            -- فحص هل الإيقاف التلقائي عند انتهاء التاريخ مفعّل (افتراضياً FALSE — غير إلزامي حمايةً لفترة الامتحانات!)
            auto_pause_flag := LOWER(COALESCE(school_cfg->>'auto_pause_on_expiry', 'false')) IN ('true', '1', 'yes');

            -- فحص تاريخ انتهاء التفعيل المحدود إن وُجد (صيغة YYYY-MM-DD)
            exp_text := BTRIM(COALESCE(school_cfg->>'subscription_expires_at', ''));
            IF exp_text ~ '^\d{4}-\d{2}-\d{2}' THEN
                BEGIN
                    exp_date := SUBSTRING(exp_text FROM 1 FOR 10)::DATE;
                    days_left := exp_date - CURRENT_DATE;
                    IF days_left < 0 AND auto_pause_flag THEN
                        is_cloud_paused := TRUE;
                        IF pause_msg = '' THEN
                            pause_msg := 'توقف الربط السحابي بسبب انتهاء مدة التفعيل بتاريخ (' || exp_date::TEXT || '). جميع بياناتك تعمل محلياً بشكل طبيعي، وبإمكانك إعادة تفعيل السحابة بالتواصل عبر قناة الواتساب.';
                        END IF;
                    END IF;
                EXCEPTION WHEN OTHERS THEN
                    exp_date := NULL;
                    days_left := NULL;
                END;
            END IF;

            IF is_cloud_paused THEN
                RETURN jsonb_build_object(
                    'blocked', FALSE,
                    'scope', 'cloud_paused',
                    'reason', pause_msg,
                    'cloud_paused', TRUE,
                    'notice_type', 'cloud_paused',
                    'cloud_notice', pause_msg,
                    'days_remaining', COALESCE(days_left, 0),
                    'renewal_url', renewal_link,
                    'checked_at', NOW()
                );
            END IF;

            -- تنبيه مخصص من المطوّر (السحابة مستمرة بالعمل 100%!)
            admin_notice := BTRIM(COALESCE(school_cfg->>'admin_notice', ''));
            IF admin_notice <> '' THEN
                RETURN jsonb_build_object(
                    'blocked', FALSE,
                    'scope', 'active',
                    'reason', '',
                    'cloud_paused', FALSE,
                    'notice_type', 'warning',
                    'cloud_notice', admin_notice,
                    'days_remaining', days_left,
                    'renewal_url', renewal_link,
                    'checked_at', NOW()
                );
            ELSIF days_left IS NOT NULL AND days_left < 0 THEN
                -- انتهت المدة لكن الإيقاف غير إلزامي (تبقى المدرسة مرتبطة بالسحابة دون إرباك!)
                RETURN jsonb_build_object(
                    'blocked', FALSE,
                    'scope', 'active',
                    'reason', '',
                    'cloud_paused', FALSE,
                    'notice_type', 'warning',
                    'cloud_notice', 'تنبيه: انتهت مدة التفعيل المحدود بتاريخ (' || exp_date::TEXT || '). تم إبقاء الربط السحابي مفتوحاً حرصاً على استمرار عملكم دون إرباك — يرجى التواصل عبر قناة الواتساب لتجديد التفعيل متى أمكن.',
                    'days_remaining', 0,
                    'renewal_url', renewal_link,
                    'checked_at', NOW()
                );
            ELSIF days_left IS NOT NULL AND days_left >= 0 AND days_left <= 10 THEN
                RETURN jsonb_build_object(
                    'blocked', FALSE,
                    'scope', 'active',
                    'reason', '',
                    'cloud_paused', FALSE,
                    'notice_type', 'warning',
                    'cloud_notice', 'تنبيه: يتبقى (' || days_left || ') أيام على موعد تجديد التفعيل السحابي (' || exp_date::TEXT || '). يرجى التواصل عبر قناة الواتساب لتجديد التفعيل.',
                    'days_remaining', days_left,
                    'renewal_url', renewal_link,
                    'checked_at', NOW()
                );
            END IF;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'blocked', FALSE,
        'scope', 'active',
        'reason', '',
        'cloud_paused', FALSE,
        'notice_type', 'none',
        'cloud_notice', '',
        'days_remaining', NULL,
        'renewal_url', renewal_link,
        'checked_at', NOW()
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_app_access_status(TEXT, TEXT) TO anon, authenticated, service_role;

-- 4) دالة عرض قائمة المدارس المرخّصة لتطبيق مولّد الأكواد (KeyGen v2.3 — محمية برمز المالك السري)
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
                'auto_pause_on_expiry', LOWER(COALESCE(s.config->>'auto_pause_on_expiry', 'false')) IN ('true', '1', 'yes')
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

GRANT EXECUTE ON FUNCTION public.admin_list_licensed_schools(TEXT) TO anon, authenticated, service_role;

-- 5) دالة التحكم المباشر بالمدرسة من تطبيق مولّد الأكواد (إرسال تنبيه / تاريخ انتهاء غير إلزامي / إيقاف أو إطلاق السحابة)
CREATE OR REPLACE FUNCTION public.admin_control_school_cloud(
    p_admin_secret TEXT,
    p_action TEXT,
    p_school_id TEXT,
    p_message TEXT DEFAULT '',
    p_expires_at TEXT DEFAULT '',
    p_auto_pause BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    expected_secret TEXT := '';
    clean_school TEXT := BTRIM(COALESCE(p_school_id, ''));
    clean_action TEXT := LOWER(BTRIM(COALESCE(p_action, '')));
    clean_msg TEXT := BTRIM(COALESCE(p_message, ''));
    clean_exp TEXT := BTRIM(COALESCE(p_expires_at, ''));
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
        RETURN jsonb_build_object('ok', FALSE, 'error', 'معرّف المدرسة مطلوب');
    END IF;

    IF clean_action = 'send_notice' THEN
        UPDATE public.schools
        SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object(
            'admin_notice', clean_msg
        )
        WHERE id = clean_school;
        GET DIAGNOSTICS affected_rows = ROW_COUNT;

    ELSIF clean_action = 'clear_notice' THEN
        UPDATE public.schools
        SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object(
            'admin_notice', ''
        )
        WHERE id = clean_school;
        GET DIAGNOSTICS affected_rows = ROW_COUNT;

    ELSIF clean_action = 'set_expiry' THEN
        UPDATE public.schools
        SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object(
            'subscription_expires_at', clean_exp,
            'auto_pause_on_expiry', COALESCE(p_auto_pause, FALSE)
        ) || CASE WHEN clean_msg <> '' THEN jsonb_build_object('admin_notice', clean_msg) ELSE '{}'::jsonb END
        WHERE id = clean_school;
        GET DIAGNOSTICS affected_rows = ROW_COUNT;

    ELSIF clean_action = 'pause_cloud' THEN
        UPDATE public.schools
        SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object(
            'cloud_paused', TRUE,
            'cloud_pause_reason', COALESCE(NULLIF(clean_msg, ''), 'توقف الربط السحابي بسبب انتهاء التفعيل. جميع بياناتك تعمل محلياً بشكل طبيعي، وبإمكانك إعادة التفعيل بالتواصل عبر قناة الواتساب.')
        )
        WHERE id = clean_school;
        GET DIAGNOSTICS affected_rows = ROW_COUNT;

    ELSIF clean_action = 'resume_cloud' THEN
        UPDATE public.schools
        SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object(
            'cloud_paused', FALSE,
            'is_suspended', FALSE,
            'cloud_pause_reason', '',
            'admin_notice', ''
        ) || CASE WHEN clean_exp <> '' THEN jsonb_build_object('subscription_expires_at', clean_exp, 'auto_pause_on_expiry', COALESCE(p_auto_pause, FALSE)) ELSE '{}'::jsonb END
        WHERE id = clean_school;
        GET DIAGNOSTICS affected_rows = ROW_COUNT;

    ELSE
        RETURN jsonb_build_object('ok', FALSE, 'error', 'إجراء غير معروف: ' || clean_action);
    END IF;

    IF affected_rows = 0 THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'لم يتم العثور على المدرسة في السحابة');
    END IF;

    RETURN jsonb_build_object('ok', TRUE, 'message', 'تم تحديث حالة المدرسة السحابية بنجاح ✓');
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_control_school_cloud(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

SELECT 'تم تحديث نظام التحكم السحابي المرن ولوحة إدارة KeyGen بنجاح!' AS status;
