-- Use a narrowly scoped SECURITY DEFINER predicate for teacher review access.
create or replace function public.can_review_student_practice(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.profiles reviewer
    join public.profiles student on student.id=p_student_id
    where reviewer.id=auth.uid()
      and reviewer.is_active=true
      and student.is_active=true
      and (
        reviewer.role='super_admin'
        or (reviewer.role='institution_admin'
            and reviewer.institution_id is not distinct from student.institution_id)
        or (
          reviewer.role='teacher'
          and reviewer.institution_id is not null
          and reviewer.institution_id=student.institution_id
          and exists (
            select 1
            from public.class_groups cg
            join public.class_group_members cgm on cgm.group_id=cg.id
            where cg.teacher_id=reviewer.id
              and cg.is_active=true
              and cg.institution_id=reviewer.institution_id
              and cgm.user_id=student.id
              and cgm.member_role='student'
          )
        )
      )
  );
$$;
revoke all on function public.can_review_student_practice(uuid) from public,anon;
grant execute on function public.can_review_student_practice(uuid) to authenticated;

drop policy if exists practice_attempts_read_own on public.practice_attempts;
create policy practice_attempts_read_own on public.practice_attempts
  for select to authenticated using (
    student_id=(select auth.uid())
    or public.can_review_student_practice(student_id)
  );

drop policy if exists practice_answers_read_own on public.practice_attempt_answers;
create policy practice_answers_read_own on public.practice_attempt_answers
  for select to authenticated using (
    exists(
      select 1 from public.practice_attempts a
      where a.id=attempt_id and (
        a.student_id=(select auth.uid())
        or public.can_review_student_practice(a.student_id)
      )
    )
  );
