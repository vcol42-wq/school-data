-- ==============================================================================
-- الخطوة 1: نظام التحكم عن بُعد (إيقاف الربط السحابي فقط + تنبيه عند كل فتح + إيقاف طارئ أمني)
-- آمن 100% للتنفيذ على قاعدة البيانات الحية (لا يحذف أي بيانات)
-- ==============================================================================

ALTER TABLE public.desktop_licenses ADD COLUMN IF NOT EXISTS is_revoked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.desktop_licenses ADD COLUMN IF NOT EXISTS revoke_reason TEXT;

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
    ('renewal_url', '', 'رابط صفحة التجديد والدفع الإلكتروني (اختياري — يظهر كزر تجديد عند إضافته)')
ON CONFLICT (control_key) DO NOTHING;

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

    -- 1) إيقاف طارئ أمني شامل للتطبيق بالكامل (عند الاختراق أو الطوارئ القصوى فقط)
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

    -- 2) سحب مفتاح ترخيص محدد (انتهاك جسيم)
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

    -- 3) فحص اشتراك المدرسة (إيقاف الربط السحابي فقط مع بقاء التطبيق يعمل محلياً 100%!)
    IF clean_school_id <> '' AND clean_school_id <> 'school_01' AND clean_school_id NOT LIKE 'SCH-LOCAL-%' THEN
        SELECT s.config INTO school_cfg
        FROM public.schools s
        WHERE s.id = clean_school_id
        LIMIT 1;

        IF school_cfg IS NOT NULL THEN
            -- فحص الإيقاف اليدوي للربط السحابي
            IF LOWER(COALESCE(school_cfg->>'cloud_paused', school_cfg->>'is_suspended', 'false')) IN ('true', '1', 'yes') THEN
                is_cloud_paused := TRUE;
                pause_msg := COALESCE(
                    NULLIF(BTRIM(school_cfg->>'cloud_pause_reason'), ''),
                    NULLIF(BTRIM(school_cfg->>'suspend_reason'), ''),
                    'توقف الربط السحابي بسبب انتهاء الاشتراك. جميع بياناتك وأدوات سطح المكتب تعمل محلياً بشكل طبيعي، وبإمكانك إعادة تفعيل الاشتراك السحابي بسهولة.'
                );
            END IF;

            -- فحص تاريخ انتهاء الاشتراك إن وُجد (صيغة YYYY-MM-DD)
            exp_text := BTRIM(COALESCE(school_cfg->>'subscription_expires_at', ''));
            IF exp_text ~ '^\d{4}-\d{2}-\d{2}' THEN
                BEGIN
                    exp_date := SUBSTRING(exp_text FROM 1 FOR 10)::DATE;
                    days_left := exp_date - CURRENT_DATE;
                    IF days_left < 0 THEN
                        is_cloud_paused := TRUE;
                        IF pause_msg = '' THEN
                            pause_msg := 'توقف الربط السحابي بسبب انتهاء مدة الاشتراك بتاريخ (' || exp_date::TEXT || '). جميع بياناتك تعمل محلياً بشكل طبيعي، وبإمكانك إعادة تفعيل الاشتراك السحابي في أي وقت.';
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

            -- تنبيه مخصص من المطوّر أو تنبيه تلقائي قبل الانتهاء بـ 10 أيام (السحابة مستمرة بالعمل!)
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
            ELSIF days_left IS NOT NULL AND days_left >= 0 AND days_left <= 10 THEN
                RETURN jsonb_build_object(
                    'blocked', FALSE,
                    'scope', 'active',
                    'reason', '',
                    'cloud_paused', FALSE,
                    'notice_type', 'warning',
                    'cloud_notice', 'تنبيه: يتبقى (' || days_left || ') أيام على انتهاء اشتراك الربط السحابي. يرجى التجديد لتفادي توقف المزامنة مع الهواتف.',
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

NOTIFY pgrst, 'reload schema';

SELECT 'تم تحديث نظام إيقاف الربط السحابي فقط والتنبيهات بنجاح!' AS status;

-- ==============================================================================
-- أوامر التحكم السريع (سطر واحد تنسخه وتنفذه متى احتجت):
-- ==============================================================================
-- 1) إيقاف الربط السحابي فقط لمدرسة محددة (يبقى سطح المكتب يعمل محلياً 100% + رسالة عند كل فتح):
-- UPDATE public.schools SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object('cloud_paused', true, 'cloud_pause_reason', 'توقف الربط السحابي بسبب انتهاء الاشتراك. جميع بياناتك تعمل محلياً بشكل طبيعي، وبإمكانك إعادة التفعيل بالتواصل معنا.') WHERE id = 'SCH-XXXX-0000';
--
-- 2) إعادة إطلاق الربط السحابي للمدرسة فوراً:
-- UPDATE public.schools SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object('cloud_paused', false, 'is_suspended', false, 'cloud_pause_reason', '', 'admin_notice', '') WHERE id = 'SCH-XXXX-0000';
--
-- 3) إرسال رسالة تنبيه قبل الانتهاء (بدون إيقاف السحابة):
-- UPDATE public.schools SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object('admin_notice', 'تنبيه: يتبقى 5 أيام على انتهاء فترة التفعيل السحابي، يرجى التواصل للتجديد.') WHERE id = 'SCH-XXXX-0000';
--
-- 4) تحديد تاريخ انتهاء تلقائي (ينبّه قبل 10 أيام ثم يوقف السحابة فقط عند انتهائه):
-- UPDATE public.schools SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object('subscription_expires_at', '2027-01-31') WHERE id = 'SCH-XXXX-0000';
--
-- 5) إيقاف طارئ أمني شامل للتطبيق بالكامل (أو إعادة تشغيله بوضع 'false'):
-- UPDATE public.app_remote_control SET control_value = 'true', updated_at = NOW() WHERE control_key = 'emergency_kill_switch';
