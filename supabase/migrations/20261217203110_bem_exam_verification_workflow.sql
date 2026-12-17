ALTER TABLE public.exam_papers
  ADD COLUMN IF NOT EXISTS session text NOT NULL DEFAULT 'الدورة العادية',
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS license_note text,
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS is_official boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS paper_sha256s text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS solution_sha256s text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS paper_sizes bigint[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS solution_sizes bigint[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS paper_page_counts integer[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS solution_page_counts integer[] NOT NULL DEFAULT '{}';

ALTER TABLE public.exam_papers
  ADD CONSTRAINT exam_papers_verification_status_check CHECK (verification_status IN ('pending','verified','rejected')),
  ADD CONSTRAINT exam_papers_bem_subject_required CHECK (exam_type <> 'BEM' OR subject_id IS NOT NULL),
  ADD CONSTRAINT exam_papers_bem_published_requires_verified CHECK (
    NOT is_published OR exam_type <> 'BEM'
    OR (verification_status='verified' AND is_official=true AND coalesce(cardinality(image_paths),0)>0)
  ),
  ADD CONSTRAINT exam_papers_source_url_https_check CHECK (source_url IS NULL OR source_url ~ '^https://'),
  ADD CONSTRAINT exam_papers_license_note_length_check CHECK (license_note IS NULL OR length(license_note)<=1000),
  ADD CONSTRAINT exam_papers_session_length_check CHECK (length(session)<=80);

CREATE UNIQUE INDEX exam_papers_bem_year_subject_session_unique
ON public.exam_papers(year,subject_id,session)
WHERE exam_type='BEM' AND subject_id IS NOT NULL;

ALTER POLICY "admins manage exams by tenant" ON public.exam_papers
USING (
  public.is_super_admin()
  OR (
    public.current_profile_role()='institution_admin'
    AND institution_id=public.current_institution_id()
    AND exam_type<>'BEM'
  )
)
WITH CHECK (
  public.is_super_admin()
  OR (
    public.current_profile_role()='institution_admin'
    AND institution_id=public.current_institution_id()
    AND exam_type<>'BEM'
  )
);

ALTER POLICY "read published exams by tenant" ON public.exam_papers
USING (
  (
    is_published
    AND (exam_type<>'BEM' OR (verification_status='verified' AND is_official=true))
    AND (institution_id IS NULL OR institution_id=public.current_institution_id())
  )
  OR public.is_super_admin()
  OR (public.current_profile_role()='institution_admin' AND institution_id=public.current_institution_id())
);

CREATE OR REPLACE FUNCTION public.admin_verify_bem_exam(p_exam_id uuid,p_rights_confirmed boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public'
AS $function$
DECLARE v_exam public.exam_papers%rowtype;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO v_exam FROM public.exam_papers WHERE id=p_exam_id FOR UPDATE;
  IF NOT FOUND OR v_exam.exam_type<>'BEM' THEN RAISE EXCEPTION 'BEM exam not found'; END IF;
  IF coalesce(cardinality(v_exam.image_paths),0)=0 THEN RAISE EXCEPTION 'paper PDF is required'; END IF;
  IF cardinality(v_exam.paper_sha256s)<>cardinality(v_exam.image_paths)
     OR cardinality(v_exam.paper_sizes)<>cardinality(v_exam.image_paths)
     OR cardinality(v_exam.paper_page_counts)<>cardinality(v_exam.image_paths) THEN
    RAISE EXCEPTION 'paper metadata incomplete';
  END IF;
  IF EXISTS(SELECT 1 FROM unnest(v_exam.image_paths) p WHERE right(lower(p),4)<>'.pdf') THEN
    RAISE EXCEPTION 'all paper files must be PDF';
  END IF;
  IF EXISTS(SELECT 1 FROM unnest(v_exam.paper_sha256s) h WHERE h !~ '^[0-9a-f]{64}$')
     OR EXISTS(SELECT 1 FROM unnest(v_exam.paper_sizes) z WHERE z<=0)
     OR EXISTS(SELECT 1 FROM unnest(v_exam.paper_page_counts) n WHERE n<=0) THEN
    RAISE EXCEPTION 'paper PDF validation metadata invalid';
  END IF;
  IF coalesce(cardinality(v_exam.solution_paths),0)>0 THEN
    IF cardinality(v_exam.solution_sha256s)<>cardinality(v_exam.solution_paths)
       OR cardinality(v_exam.solution_sizes)<>cardinality(v_exam.solution_paths)
       OR cardinality(v_exam.solution_page_counts)<>cardinality(v_exam.solution_paths) THEN
      RAISE EXCEPTION 'solution metadata incomplete';
    END IF;
    IF EXISTS(SELECT 1 FROM unnest(v_exam.solution_paths) p WHERE right(lower(p),4)<>'.pdf')
       OR EXISTS(SELECT 1 FROM unnest(v_exam.solution_sha256s) h WHERE h !~ '^[0-9a-f]{64}$')
       OR EXISTS(SELECT 1 FROM unnest(v_exam.solution_sizes) z WHERE z<=0)
       OR EXISTS(SELECT 1 FROM unnest(v_exam.solution_page_counts) n WHERE n<=0) THEN
      RAISE EXCEPTION 'solution PDF validation metadata invalid';
    END IF;
  END IF;
  IF nullif(trim(v_exam.source_label),'') IS NULL OR nullif(trim(v_exam.license_note),'') IS NULL THEN
    RAISE EXCEPTION 'source and rights note are required';
  END IF;
  IF p_rights_confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'republication rights must be confirmed'; END IF;
  UPDATE public.exam_papers
  SET verification_status='verified',is_official=true,verified_at=now(),is_published=true
  WHERE id=p_exam_id;
  INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
  VALUES(auth.uid(),'bem_exam_verified','exam_paper',p_exam_id::text,
    jsonb_build_object('year',v_exam.year,'subject_id',v_exam.subject_id,'source_label',v_exam.source_label,
      'paper_files',cardinality(v_exam.image_paths),'solution_files',cardinality(v_exam.solution_paths)));
  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_reject_bem_exam(p_exam_id uuid,p_reason text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public'
AS $function$
DECLARE v_exam public.exam_papers%rowtype;
BEGIN
  IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'rejection reason required'; END IF;
  SELECT * INTO v_exam FROM public.exam_papers WHERE id=p_exam_id FOR UPDATE;
  IF NOT FOUND OR v_exam.exam_type<>'BEM' THEN RAISE EXCEPTION 'BEM exam not found'; END IF;
  UPDATE public.exam_papers
  SET verification_status='rejected',is_official=false,is_published=false,verified_at=now(),
      license_note=left(coalesce(license_note,'')||E'\nرفض المراجعة: '||trim(p_reason),1000)
  WHERE id=p_exam_id;
  INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
  VALUES(auth.uid(),'bem_exam_rejected','exam_paper',p_exam_id::text,
    jsonb_build_object('year',v_exam.year,'subject_id',v_exam.subject_id,'reason',trim(p_reason)));
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_verify_bem_exam(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_bem_exam(uuid,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_reject_bem_exam(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_reject_bem_exam(uuid,text) TO authenticated;

-- Rollback: drop the two verification RPCs, restore the prior exam_papers
-- policies, then remove the named constraints, index and added columns.
