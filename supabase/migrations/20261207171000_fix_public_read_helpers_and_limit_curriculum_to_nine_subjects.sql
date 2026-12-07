-- Public RLS policies invoke these SECURITY DEFINER helpers.
-- Anonymous callers receive null/false for identity-scoped checks, while published global content stays readable.
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon;
GRANT EXECUTE ON FUNCTION public.current_profile_role() TO anon;
GRANT EXECUTE ON FUNCTION public.current_institution_id() TO anon;

-- Preserve optional-subject records but remove them from the active nine-subject curriculum.
UPDATE public.subjects
SET is_active = false
WHERE name IN ('اللغة الأمازيغية', 'الإعلام الآلي', 'التربية الفنية', 'التربية الموسيقية')
  AND is_active = true;
