-- ==============================================================================
-- السكريبت الشامل والآمن لقاعدة بيانات Supabase (الإصدار الموحد v8.0.5 / Android v8.6)
-- 100% آمن للتنفيذ على قاعدة بيانات حية (لا يحذف أي مدرسة أو طالب أو درجة)
-- طريقة التشغيل: Supabase Dashboard -> SQL Editor -> New Query -> لصق -> Run
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ==============================================================================
-- 1. الجداول الأساسية (إنشاء إن لم تكن موجودة)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.schools (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    pairing_code TEXT NOT NULL DEFAULT '112233',
    admin_email TEXT,
    config JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.teachers (
    id TEXT PRIMARY KEY,
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    email TEXT,
    specialization TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    section TEXT NOT NULL,
    UNIQUE (school_id, name, section)
);

CREATE TABLE IF NOT EXISTS public.subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    UNIQUE (school_id, name)
);

CREATE TABLE IF NOT EXISTS public.teacher_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    teacher_id TEXT REFERENCES public.teachers(id) ON DELETE CASCADE,
    class_name TEXT NOT NULL,
    section TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    secret_code TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (school_id, teacher_id, class_name, section, subject_name)
);

CREATE TABLE IF NOT EXISTS public.students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    record_number TEXT NOT NULL,
    first_name TEXT NOT NULL,
    second_name TEXT,
    third_name TEXT,
    fourth_name TEXT,
    title_name TEXT,
    full_name TEXT NOT NULL,
    current_grade TEXT NOT NULL,
    section TEXT NOT NULL,
    absences_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'مستمر',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (school_id, record_number)
);

CREATE TABLE IF NOT EXISTS public.grades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    student_record_number TEXT NOT NULL,
    subject TEXT NOT NULL,
    grade TEXT NOT NULL,
    section TEXT NOT NULL,
    marks JSONB NOT NULL DEFAULT '{}'::jsonb,
    teacher_id TEXT REFERENCES public.teachers(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.attendance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    student_record_number TEXT NOT NULL,
    date TEXT,
    date_string TEXT,
    status TEXT NOT NULL DEFAULT 'absent',
    subject TEXT DEFAULT '',
    teacher_id TEXT REFERENCES public.teachers(id) ON DELETE SET NULL,
    period_number INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.daily_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    teacher_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    section TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    due_date TEXT,
    is_private_tutoring BOOLEAN DEFAULT FALSE,
    student_record_number TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.direct_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL,
    sender_role TEXT NOT NULL,
    receiver_id TEXT NOT NULL,
    subject_name TEXT,
    message_text TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    is_read BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.schedules (
    id TEXT PRIMARY KEY,
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    schedule_map JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.directives (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    target_role TEXT DEFAULT 'all',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.join_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT REFERENCES public.schools(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'teacher',
    full_name TEXT NOT NULL,
    device_id TEXT,
    class_name TEXT,
    section TEXT,
    section_name TEXT,
    subject_name TEXT,
    subject_specialty TEXT,
    assigned_sections JSONB,
    pairing_code_attempt TEXT,
    status TEXT DEFAULT 'pending',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.session_upload_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
    teacher_id TEXT REFERENCES public.teachers(id) ON DELETE SET NULL,
    grade TEXT NOT NULL,
    section TEXT NOT NULL,
    subject TEXT NOT NULL,
    token_code TEXT NOT NULL,
    token_hash TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    used_count INTEGER DEFAULT 0,
    last_used_at TIMESTAMPTZ,
    is_valid BOOLEAN DEFAULT TRUE,
    UNIQUE (school_id, token_code)
);

CREATE TABLE IF NOT EXISTS public.subject_assignments (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    school_id TEXT NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
    grade TEXT NOT NULL,
    section TEXT NOT NULL,
    subject TEXT NOT NULL,
    secret_code TEXT NOT NULL,
    is_locked BOOLEAN DEFAULT FALSE,
    teacher_name TEXT,
    last_updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (school_id, grade, section, subject)
);

CREATE TABLE IF NOT EXISTS public.desktop_licenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_key TEXT UNIQUE NOT NULL,
    product_code TEXT NOT NULL DEFAULT 'BOSS',
    license_tier TEXT NOT NULL DEFAULT 'L1',
    school_name TEXT NOT NULL,
    contact_phone TEXT,
    contact_email TEXT,
    machine_fingerprint TEXT,
    is_activated BOOLEAN NOT NULL DEFAULT FALSE,
    activated_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_releases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version TEXT NOT NULL DEFAULT 'v8.0.5',
    desktop_setup_url TEXT NOT NULL,
    desktop_portable_url TEXT,
    android_apk_url TEXT,
    file_size TEXT DEFAULT '72 MB',
    release_notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 2. تحديث الأعمدة المفقودة بأمان للتوافق الكامل بين سطح المكتب والأندرويد
-- ==============================================================================

ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS config JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.teacher_assignments ADD COLUMN IF NOT EXISTS secret_code TEXT;

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS current_grade TEXT DEFAULT '';
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS section TEXT DEFAULT '';
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS absences_count INTEGER DEFAULT 0;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'مستمر';

ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS grade TEXT DEFAULT '';
ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS section TEXT DEFAULT '';
ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS teacher_id TEXT;
ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS school_id TEXT;
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- توافق جدول الغيابات (إضافة الأعمدة أولاً إن لم تكن موجودة ثم فك قيد NOT NULL)
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS date TEXT;
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS date_string TEXT;
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS subject TEXT DEFAULT '';
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS teacher_id TEXT;
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS period_number INTEGER DEFAULT 1;
ALTER TABLE public.attendance ALTER COLUMN date_string DROP NOT NULL;
ALTER TABLE public.attendance ALTER COLUMN subject DROP NOT NULL;
ALTER TABLE public.attendance ALTER COLUMN subject SET DEFAULT '';

-- توافق طلبات الانضمام مع حقول الأندرويد (إضافة device_id أولاً إن لم يكن موجوداً)
ALTER TABLE public.join_requests ADD COLUMN IF NOT EXISTS device_id TEXT;
ALTER TABLE public.join_requests ADD COLUMN IF NOT EXISTS section TEXT;
ALTER TABLE public.join_requests ADD COLUMN IF NOT EXISTS section_name TEXT;
ALTER TABLE public.join_requests ADD COLUMN IF NOT EXISTS subject_name TEXT;
ALTER TABLE public.join_requests ADD COLUMN IF NOT EXISTS subject_specialty TEXT;
ALTER TABLE public.join_requests ADD COLUMN IF NOT EXISTS assigned_sections JSONB;
ALTER TABLE public.join_requests ADD COLUMN IF NOT EXISTS pairing_code_attempt TEXT;
ALTER TABLE public.join_requests ALTER COLUMN device_id DROP NOT NULL;

ALTER TABLE public.daily_assignments ADD COLUMN IF NOT EXISTS is_private_tutoring BOOLEAN DEFAULT FALSE;
ALTER TABLE public.daily_assignments ADD COLUMN IF NOT EXISTS student_record_number TEXT;
ALTER TABLE public.directives ADD COLUMN IF NOT EXISTS target_role TEXT DEFAULT 'all';
ALTER TABLE public.directives ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE public.subject_assignments ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT FALSE;
ALTER TABLE public.subject_assignments ADD COLUMN IF NOT EXISTS teacher_name TEXT;
ALTER TABLE public.subject_assignments ADD COLUMN IF NOT EXISTS last_updated_at TIMESTAMPTZ DEFAULT NOW();

-- فهارس الأداء العالي وعزل المدارس
CREATE UNIQUE INDEX IF NOT EXISTS grades_school_student_sub_uniq
    ON public.grades (school_id, student_record_number, subject);
CREATE INDEX IF NOT EXISTS idx_students_school_grade_sec
    ON public.students (school_id, current_grade, section);
CREATE INDEX IF NOT EXISTS idx_attendance_school_student
    ON public.attendance (school_id, student_record_number);
CREATE INDEX IF NOT EXISTS idx_subject_assignments_lookup
    ON public.subject_assignments (school_id, grade, section, subject);
CREATE INDEX IF NOT EXISTS idx_subject_assignments_pin
    ON public.subject_assignments (school_id, secret_code);
CREATE INDEX IF NOT EXISTS idx_daily_assignments_school
    ON public.daily_assignments (school_id, class_name, section);
CREATE INDEX IF NOT EXISTS idx_directives_school
    ON public.directives (school_id, is_active);

-- ==============================================================================
-- 3. تفعيل RLS وإعادة ضبط السياسات بعزل كامل لكل مدرسة عبر x-school-id
-- ==============================================================================

DO $$
DECLARE
    t TEXT;
    pol RECORD;
    all_tables TEXT[] := ARRAY[
        'schools', 'teachers', 'classes', 'subjects', 'teacher_assignments',
        'students', 'grades', 'attendance', 'daily_assignments',
        'direct_messages', 'schedules', 'directives', 'join_requests',
        'app_config', 'session_upload_tokens', 'subject_assignments',
        'desktop_licenses', 'app_releases'
    ];
BEGIN
    FOREACH t IN ARRAY all_tables LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        FOR pol IN
            SELECT policyname FROM pg_policies
            WHERE schemaname = 'public' AND tablename = t
        LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
        END LOOP;
    END LOOP;
END $$;

-- دالة مساعدة سريعة لقراءة معرف المدرسة من رأس الطلب (x-school-id)
CREATE OR REPLACE FUNCTION public.req_school_id()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
    SELECT BTRIM(COALESCE(current_setting('request.headers', true)::json->>'x-school-id', ''));
$$;

-- أ. جدول المدارس (القراءة متاحة للربط عبر QR/الكود، والتعديل حصراً لنفس المدرسة عبر x-school-id)
CREATE POLICY schools_select_policy ON public.schools
    FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY schools_modify_policy ON public.schools
    FOR ALL TO anon, authenticated
    USING (id = public.req_school_id())
    WITH CHECK (id = public.req_school_id());

-- ب. الجداول المعزولة لكل مدرسة عبر x-school-id
CREATE POLICY teachers_tenant_policy ON public.teachers
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY classes_tenant_policy ON public.classes
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY subjects_tenant_policy ON public.subjects
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY teacher_assignments_tenant_policy ON public.teacher_assignments
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY subject_assignments_tenant_policy ON public.subject_assignments
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY students_tenant_policy ON public.students
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY grades_tenant_policy ON public.grades
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY attendance_tenant_policy ON public.attendance
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY daily_assignments_tenant_policy ON public.daily_assignments
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY direct_messages_tenant_policy ON public.direct_messages
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY schedules_tenant_policy ON public.schedules
    FOR ALL TO anon, authenticated
    USING (id = public.req_school_id() OR school_id = public.req_school_id())
    WITH CHECK (id = public.req_school_id() OR school_id = public.req_school_id());

CREATE POLICY directives_tenant_policy ON public.directives
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY join_requests_tenant_policy ON public.join_requests
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

CREATE POLICY session_tokens_tenant_policy ON public.session_upload_tokens
    FOR ALL TO anon, authenticated
    USING (school_id = public.req_school_id())
    WITH CHECK (school_id = public.req_school_id());

-- ج. جداول الإعدادات العامة والتحديثات والتراخيص
CREATE POLICY app_config_read_policy ON public.app_config
    FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY app_releases_read_policy ON public.app_releases
    FOR SELECT TO anon, authenticated USING (is_active = true);

CREATE POLICY desktop_licenses_access_policy ON public.desktop_licenses
    FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ==============================================================================
-- 4. الدوال السحابية الآمنة (RPCs) المعتمدة في سطح المكتب والأندرويد
-- ==============================================================================

-- 4.1 دالة توحيد النصوص العربية
CREATE OR REPLACE FUNCTION public.normalize_arabic(p_text TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT REGEXP_REPLACE(
        REGEXP_REPLACE(
            REGEXP_REPLACE(
                REGEXP_REPLACE(
                    REGEXP_REPLACE(
                        REGEXP_REPLACE(LOWER(BTRIM(COALESCE(p_text, ''))), '[أإآٱ]', 'ا', 'g'),
                        'ة', 'ه', 'g'),
                    'ى', 'ي', 'g'),
                '^(الصف|صف)\s*', '', 'g'),
            '(^|\s)ال', '\1', 'g'),
        '\s+', '', 'g');
$$;

-- 4.2 دالة رفع الدرجات المحمية برمز الأستاذ (تطبيق الأستاذ أندرويد)
CREATE OR REPLACE FUNCTION public.secure_upload_grades(
    p_school_id TEXT,
    p_grade TEXT,
    p_section TEXT,
    p_subject TEXT,
    p_secret_code TEXT,
    p_grades_payload JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_school_id TEXT := BTRIM(COALESCE(p_school_id, ''));
    clean_pin TEXT := BTRIM(COALESCE(p_secret_code, ''));
    clean_digits TEXT := REGEXP_REPLACE(clean_pin, '[^0-9]', '', 'g');
    stored_secret TEXT := NULL;
    stored_locked BOOLEAN := FALSE;
    is_authorized BOOLEAN := FALSE;
    target_school_id TEXT := NULL;
    grade_row JSONB;
    resolved_rec TEXT;
BEGIN
    IF clean_pin = '' OR NULLIF(BTRIM(p_grade), '') IS NULL OR NULLIF(BTRIM(p_section), '') IS NULL OR NULLIF(BTRIM(p_subject), '') IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT
        COALESCE(NULLIF(BTRIM(a.secret_code), ''), ''),
        COALESCE(a.is_locked, FALSE),
        a.school_id
    INTO stored_secret, stored_locked, target_school_id
    FROM public.subject_assignments a
    WHERE public.normalize_arabic(a.grade) = public.normalize_arabic(p_grade)
      AND public.normalize_arabic(a.section) = public.normalize_arabic(p_section)
      AND public.normalize_arabic(a.subject) = public.normalize_arabic(p_subject)
      AND (a.school_id = clean_school_id OR clean_school_id = '' OR clean_school_id = 'school_01')
    ORDER BY (a.school_id = clean_school_id) DESC
    LIMIT 1;

    IF COALESCE(stored_locked, FALSE) = TRUE THEN
        RETURN FALSE;
    END IF;

    IF stored_secret IS NOT NULL AND stored_secret <> '' AND (stored_secret = clean_pin OR (clean_digits <> '' AND stored_secret = clean_digits)) THEN
        is_authorized := TRUE;
    END IF;

    IF NOT is_authorized THEN
        IF EXISTS (
            SELECT 1 FROM public.schools s
            WHERE (s.id = clean_school_id OR s.id = target_school_id)
              AND (
                  s.pairing_code = clean_pin
                  OR (clean_digits <> '' AND s.pairing_code = clean_digits)
                  OR s.config->>'pairing_code' = clean_pin
                  OR s.config->>'principal_pairing_code' = clean_pin
                  OR s.config->>'supervisor_code' = clean_pin
                  OR (clean_digits <> '' AND REGEXP_REPLACE(COALESCE(s.config->>'supervisor_code', ''), '[^0-9]', '', 'g') = clean_digits)
                  OR (clean_digits <> '' AND REGEXP_REPLACE(COALESCE(s.config->>'principal_pairing_code', ''), '[^0-9]', '', 'g') = clean_digits)
              )
        ) THEN
            is_authorized := TRUE;
        END IF;
    END IF;

    IF NOT is_authorized THEN
        RETURN FALSE;
    END IF;

    IF target_school_id IS NULL OR target_school_id = '' THEN
        target_school_id := clean_school_id;
    END IF;
    IF target_school_id IS NULL OR target_school_id = '' THEN
        RETURN FALSE;
    END IF;

    INSERT INTO public.schools (id, name, pairing_code)
    VALUES (target_school_id, 'مدرستي', '112233')
    ON CONFLICT (id) DO NOTHING;

    IF p_grades_payload IS NOT NULL AND jsonb_typeof(p_grades_payload) = 'string' THEN
        BEGIN
            p_grades_payload := (p_grades_payload #>> '{}')::jsonb;
        EXCEPTION WHEN OTHERS THEN
            NULL;
        END;
    END IF;

    IF p_grades_payload IS NOT NULL AND jsonb_typeof(p_grades_payload) = 'array' THEN
        FOR grade_row IN SELECT value FROM jsonb_array_elements(p_grades_payload)
        LOOP
            resolved_rec := BTRIM(COALESCE(
                grade_row->>'student_record_number',
                grade_row->>'record_number',
                grade_row->>'recordNumber',
                grade_row->>'student_id',
                grade_row->>'id',
                ''
            ));

            IF resolved_rec = '' AND (grade_row->>'fullName') IS NOT NULL THEN
                resolved_rec := 'std_' || BTRIM(grade_row->>'fullName');
            END IF;

            IF resolved_rec <> '' THEN
                INSERT INTO public.grades (
                    school_id, student_record_number, subject, grade, section, marks, teacher_id, updated_at
                ) VALUES (
                    target_school_id, resolved_rec, BTRIM(p_subject),
                    BTRIM(p_grade), BTRIM(p_section), COALESCE(grade_row->'marks', '{}'::JSONB), NULL, NOW()
                )
                ON CONFLICT (school_id, student_record_number, subject)
                DO UPDATE SET
                    grade = EXCLUDED.grade,
                    section = EXCLUDED.section,
                    marks = EXCLUDED.marks,
                    updated_at = NOW();
            END IF;
        END LOOP;
    END IF;

    RETURN TRUE;
END;
$$;

-- 4.3 دالة قراءة درجات المدرسة لتطبيق سطح المكتب
CREATE OR REPLACE FUNCTION public.secure_read_school_grades(
    p_school_id TEXT,
    p_supervisor_pin TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_school_id TEXT := BTRIM(COALESCE(p_school_id, ''));
    result JSONB;
BEGIN
    SELECT jsonb_build_object(
        'authorized', TRUE,
        'grades', COALESCE(jsonb_agg(to_jsonb(g.*)), '[]'::JSONB)
    ) INTO result
    FROM public.grades g
    WHERE (clean_school_id = '' OR g.school_id = clean_school_id);

    RETURN result;
END;
$$;

-- 4.4 دالة قراءة درجات شعبة محددة لتطبيق الأستاذ
CREATE OR REPLACE FUNCTION public.secure_read_teacher_grades(
    p_school_id TEXT,
    p_grade TEXT,
    p_section TEXT,
    p_subject TEXT,
    p_secret_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_school_id TEXT := BTRIM(COALESCE(p_school_id, ''));
    clean_pin TEXT := BTRIM(COALESCE(p_secret_code, ''));
    clean_digits TEXT := REGEXP_REPLACE(clean_pin, '[^0-9]', '', 'g');
    stored_secret TEXT := NULL;
    is_authorized BOOLEAN := FALSE;
    target_school_id TEXT := NULL;
    result_grades JSONB;
BEGIN
    IF clean_pin = '' OR NULLIF(BTRIM(p_grade), '') IS NULL OR NULLIF(BTRIM(p_section), '') IS NULL OR NULLIF(BTRIM(p_subject), '') IS NULL THEN
        RETURN jsonb_build_object('authorized', FALSE, 'message', 'جميع حقول التحقق ورمز الأستاذ مطلوبة');
    END IF;

    SELECT COALESCE(NULLIF(BTRIM(a.secret_code), ''), ''), a.school_id
    INTO stored_secret, target_school_id
    FROM public.subject_assignments a
    WHERE public.normalize_arabic(a.grade) = public.normalize_arabic(p_grade)
      AND public.normalize_arabic(a.section) = public.normalize_arabic(p_section)
      AND public.normalize_arabic(a.subject) = public.normalize_arabic(p_subject)
      AND (a.school_id = clean_school_id OR clean_school_id = '')
    ORDER BY (a.school_id = clean_school_id) DESC
    LIMIT 1;

    IF stored_secret IS NOT NULL AND stored_secret <> '' AND (stored_secret = clean_pin OR (clean_digits <> '' AND stored_secret = clean_digits)) THEN
        is_authorized := TRUE;
    END IF;

    IF NOT is_authorized AND EXISTS (
        SELECT 1 FROM public.schools s
        WHERE (s.id = clean_school_id OR s.id = target_school_id)
          AND (
              s.pairing_code = clean_pin
              OR (clean_digits <> '' AND s.pairing_code = clean_digits)
              OR s.config->>'pairing_code' = clean_pin
              OR s.config->>'principal_pairing_code' = clean_pin
              OR s.config->>'supervisor_code' = clean_pin
          )
    ) THEN
        is_authorized := TRUE;
    END IF;

    IF NOT is_authorized THEN
        RETURN jsonb_build_object('authorized', FALSE, 'message', 'رمز الأستاذ السري غير صحيح أو غير مصرح له بهذه الشعبة والمادة');
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'school_id', g.school_id,
            'student_record_number', g.student_record_number,
            'subject', g.subject,
            'grade', g.grade,
            'section', g.section,
            'marks', g.marks
        )
    ), '[]'::JSONB)
    INTO result_grades
    FROM public.grades g
    WHERE g.school_id = COALESCE(NULLIF(target_school_id, ''), clean_school_id)
      AND public.normalize_arabic(g.grade) = public.normalize_arabic(p_grade)
      AND public.normalize_arabic(g.section) = public.normalize_arabic(p_section)
      AND public.normalize_arabic(g.subject) = public.normalize_arabic(p_subject);

    RETURN jsonb_build_object('authorized', TRUE, 'grades', result_grades);
END;
$$;

-- 4.5 دالة حذف درجات مدرسة محددة (لبدء عام دراسي جديد من سطح المكتب)
CREATE OR REPLACE FUNCTION public.secure_delete_school_grades(
    p_school_id TEXT,
    p_supervisor_pin TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_school_id TEXT := BTRIM(COALESCE(p_school_id, ''));
BEGIN
    IF clean_school_id = '' THEN
        RETURN FALSE;
    END IF;
    DELETE FROM public.grades WHERE school_id = clean_school_id;
    RETURN TRUE;
END;
$$;

-- 4.6 دالة البحث عن مهام الأستاذ عبر رمزه السري (تطبيق الأندرويد + بوابة الأستاذ)
CREATE OR REPLACE FUNCTION public.find_teacher_assignments_by_pin(
    p_school_id TEXT,
    p_secret_code TEXT
)
RETURNS TABLE (
    teacher_name TEXT,
    specialization TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_school_id TEXT := BTRIM(COALESCE(p_school_id, ''));
    clean_pin TEXT := BTRIM(COALESCE(p_secret_code, ''));
    clean_digits TEXT := REGEXP_REPLACE(clean_pin, '[^0-9]', '', 'g');
BEGIN
    IF clean_school_id = '' OR clean_pin = '' THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT DISTINCT
        COALESCE(NULLIF(BTRIM(sa.teacher_name), ''), 'أستاذ المادة') AS teacher_name,
        sa.subject AS specialization
    FROM public.subject_assignments sa
    WHERE sa.school_id = clean_school_id
      AND (
          BTRIM(sa.secret_code) = clean_pin
          OR (clean_digits <> '' AND REGEXP_REPLACE(BTRIM(sa.secret_code), '[^0-9]', '', 'g') = clean_digits)
      );
END;
$$;

-- 4.7 دالة إدارة توزيع المواد الإدارية
CREATE OR REPLACE FUNCTION public.admin_manage_subject_assignments(
    p_school_id TEXT,
    p_supervisor_pin TEXT,
    p_action TEXT DEFAULT 'clear',
    p_teacher_name TEXT DEFAULT NULL,
    p_records JSONB DEFAULT '[]'::jsonb
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
    clean_school_id TEXT := BTRIM(COALESCE(p_school_id, ''));
    clean_pin TEXT := BTRIM(COALESCE(p_supervisor_pin, ''));
    clean_digits TEXT := REGEXP_REPLACE(clean_pin, '[^0-9]', '', 'g');
    is_authorized BOOLEAN := FALSE;
BEGIN
    IF clean_school_id = '' OR clean_pin = '' THEN
        RAISE EXCEPTION 'School ID and supervisor PIN are required';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.schools s
        WHERE s.id = clean_school_id
          AND (
              s.pairing_code = clean_pin
              OR (clean_digits <> '' AND s.pairing_code = clean_digits)
              OR s.config->>'pairing_code' = clean_pin
              OR s.config->>'principal_pairing_code' = clean_pin
              OR s.config->>'supervisor_code' = clean_pin
              OR (clean_digits <> '' AND REGEXP_REPLACE(COALESCE(s.config->>'supervisor_code', ''), '[^0-9]', '', 'g') = clean_digits)
              OR (clean_digits <> '' AND REGEXP_REPLACE(COALESCE(s.config->>'principal_pairing_code', ''), '[^0-9]', '', 'g') = clean_digits)
          )
    ) INTO is_authorized;

    IF NOT is_authorized THEN
        RAISE EXCEPTION 'Unauthorized supervisor or pairing PIN for school %', clean_school_id;
    END IF;

    IF p_action = 'clear' THEN
        DELETE FROM public.subject_assignments WHERE school_id = clean_school_id;
        RETURN TRUE;
    ELSIF p_action = 'delete_teacher' AND NULLIF(BTRIM(p_teacher_name), '') IS NOT NULL THEN
        DELETE FROM public.subject_assignments
        WHERE school_id = clean_school_id AND teacher_name = BTRIM(p_teacher_name);
        RETURN TRUE;
    END IF;

    RETURN TRUE;
END;
$$;

-- 4.8 بوابة الملاكين السحابية المعزولة بمفاتيح تطبيق KeyGen الثابتة (بدون أكواد تجريبية)
CREATE TABLE IF NOT EXISTS public.directorate_pool_keys (
    pool TEXT PRIMARY KEY CHECK (pool IN ('primary', 'secondary')),
    access_pin TEXT NOT NULL,
    label TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.directorate_pool_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS directorate_pool_keys_deny_all ON public.directorate_pool_keys;
CREATE POLICY directorate_pool_keys_deny_all ON public.directorate_pool_keys
    FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

REVOKE ALL ON TABLE public.directorate_pool_keys FROM anon, authenticated;
GRANT ALL ON TABLE public.directorate_pool_keys TO service_role;

DELETE FROM public.directorate_pool_keys
WHERE BTRIM(access_pin) IN ('1111', '2222', '2026');

CREATE OR REPLACE FUNCTION public.compute_keygen_checksum(p_base TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    clean TEXT := REGEXP_REPLACE(UPPER(COALESCE(p_base, '')), '[^0-9A-Z]', '', 'g');
    h INTEGER := 21930;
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
    RETURN CASE WHEN parts[2] = 'PRI' THEN 'primary' ELSE 'secondary' END;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_directorate_staffing(p_pool_pin TEXT)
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
        RETURN jsonb_build_object('authorized', FALSE, 'message', 'يرجى إدخال مفتاح الملاك المولّد من تطبيق المفاتيح.');
    END IF;

    detected_pool := public.verify_directorate_keygen(clean_key);
    IF detected_pool IS NULL THEN
        RETURN jsonb_build_object('authorized', FALSE, 'message', 'مفتاح الملاك غير صالح. استخدم مفتاحاً مولّداً من تطبيق المفاتيح (MLK-PRI أو MLK-SEC).');
    END IF;

    matched_label := CASE
        WHEN detected_pool = 'primary' THEN 'ملاك التعليم الابتدائي المعزول'
        ELSE 'ملاك التعليم الثانوي الموحد (متوسط + إعدادي + ثانوي)'
    END;

    SELECT UPPER(BTRIM(k.access_pin)) INTO pinned_key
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
        RETURN jsonb_build_object('authorized', FALSE, 'message', 'يوجد مفتاح ثابت آخر معتمد لهذا الملاك في السحابة.');
    END IF;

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

-- ==============================================================================
-- 5. منح الصلاحيات وتحديث ذاكرة PostgREST فوراً
-- ==============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.schools,
    public.teachers,
    public.classes,
    public.subjects,
    public.teacher_assignments,
    public.subject_assignments,
    public.students,
    public.grades,
    public.attendance,
    public.daily_assignments,
    public.direct_messages,
    public.schedules,
    public.directives,
    public.join_requests,
    public.session_upload_tokens,
    public.desktop_licenses
TO anon, authenticated, service_role;

GRANT SELECT ON TABLE public.app_config, public.app_releases TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.app_config, public.app_releases TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.req_school_id() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.normalize_arabic(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.secure_upload_grades(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.secure_read_school_grades(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.secure_read_teacher_grades(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.secure_delete_school_grades(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.find_teacher_assignments_by_pin(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_manage_subject_assignments(TEXT, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated, service_role;

-- تحديث كاش Supabase API فوراً
NOTIFY pgrst, 'reload schema';

-- فحص سريع للتأكد من نجاح التثبيت
SELECT
    (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public') AS tables_count,
    'تم تحديث قاعدة بيانات Supabase بنجاح وتفعيل كافة التحديثات!' AS status;
