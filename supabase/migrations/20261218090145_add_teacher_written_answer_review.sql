-- Allow assigned teachers and institution administrators to review written answers safely.
alter table public.practice_questions
  add column if not exists max_points numeric(6,2) not null default 1
  check (max_points > 0 and max_points <= 100);
alter table public.practice_attempt_answers
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;
create index if not exists practice_attempt_answers_reviewed_by_fk_idx
  on public.practice_attempt_answers(reviewed_by);

drop policy if exists practice_attempts_read_own on public.practice_attempts;
create policy practice_attempts_read_own on public.practice_attempts
  for select to authenticated using (
    student_id=(select auth.uid())
    or (select is_super_admin())
    or (
      (select current_profile_role())='institution_admin'
      and exists(select 1 from public.profiles p
        where p.id=student_id and p.institution_id=(select current_institution_id()))
    )
    or exists(
      select 1 from public.class_groups cg
      join public.class_group_members cgm on cgm.group_id=cg.id
      where cg.teacher_id=(select auth.uid()) and cg.is_active=true
        and cg.institution_id=(select current_institution_id())
        and cgm.user_id=student_id and cgm.member_role='student'
    )
  );

drop policy if exists practice_answers_read_own on public.practice_attempt_answers;
create policy practice_answers_read_own on public.practice_attempt_¶»§q«^