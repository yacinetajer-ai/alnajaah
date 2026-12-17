-- Prevent duplicate class-group names after Unicode/whitespace/case normalization.
-- Scope: one normalized name per institution and academic year.
CREATE UNIQUE INDEX IF NOT EXISTS class_groups_name_normalized_unique_idx
ON public.class_groups (
  institution_id,
  academic_year,
  lower(regexp_replace(btrim(normalize(name, NFKC)), '[[:space:]]+', ' ', 'g'))
);

-- Invite codes are compared case-insensitively by join_class_group().
-- Enforce the same normalization at storage level.
CREATE UNIQUE INDEX IF NOT EXISTS class_groups_invite_code_normalized_unique_idx
ON public.class_groups (upper(btrim(invite_code)));

-- Rollback:
-- DROP INDEX IF EXISTS public.class_groups_invite_code_normalized_unique_idx;
-- DROP INDEX IF EXISTS public.class_groups_name_normalized_unique_idx;
