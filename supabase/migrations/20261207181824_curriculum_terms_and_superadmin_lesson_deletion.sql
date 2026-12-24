ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS term text NOT NULL DEFAULT 'غير محدد',
  ADD COLUMN IF NOT EXISTS lesson_order integer NOT NULL DEFAULT 0;
ALTER TABLE public.lessons
  DROP CONSTRAINT IF EXISTS lessons_term_valid;
ALTER TABLE public.lessons
  ADD CONSTRAINT lessons_term_valid CHECK (term IN ('الفصل الأول','الفصل الثاني','الفصل الثالث','غير محدد'));
CREATE INDEX IF NOT EXISTS lessons_public_curriculum_order_idx
  ON public.lessons (subject_id, term, lesson_order, created_at DESC)
  WHERE is_published = true;
DROP POLICY IF EXISTS "scoped lesson deletes" ON public.lessons;
CREATE POLICY "super admin deletes lessons only"
  ON public.lessons FOR DELETE TO authenticated
  USING (public.is_super_admin());
COMMENT ON COLUMN public.lessons.term IS 'School term for curriculum ordering: first, second, third, or unspecified.';
COMMENT ON COLUMN public.lessons.lesson_order IS 'Manual order within subject and term.';
