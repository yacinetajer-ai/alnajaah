-- Cache auth and caller-role helpers once per statement in the practice RLS policies.
drop policy if exists practice_attempts_read_own on public.practice_attempts;
create policy practice_attempts_read_own on public.practice_attempts
  for select to authenticated using (student_id=(select auth.uid()) or (select is_super_admin()));

drop policy if exists practice_answers_read_own on public.practice_attempt_answers;
create policy practice_answers_read_own on public.practice_attempt_answers
  for select to authenticated using (
    exists(select 1 from public.practice_attempts a
      where a.id=attempt_id and (a.student_id=(select auth.uid()) or (select is_super_admin())))
  );

drop policy if exists skill_mastery_read_own on public.student_skill_mastery;
create policy skill_mastery_read_own on public.student_skill_mastery
  for select to authenticated using (student_id=(select auth.uid()) or (select is_super_admin()));

drop policy if exists study_plan_read_own on public.student_study_plan_items;
create policy study_plan_read_own on public.student_study_plan_items
  for select to authenticated using (student_id=(select auth.uid()) or (select is_super_admin()));

drop policy if exists review_schedule_read_own on public.student_review_schedule;
create policy review_schedule_read_own on public.student_review_schedule
  for select to authenticated using (student_id=(select auth.uid()) or (select is_super_admin()));

drop policy if exists practice_questions_select_scope on public.practice_questions;
create policy practice_questions_select_scope on public.practice_questions
  for select to anon, authenticated using (
    (status='published' and (institution_id is null or institution_id=(select current_institution_id())))
    or ((select auth.uid()) is not null and (
      (select is_super_admin())
      or (created_by=(select auth.uid()) and (select current_profile_role())='teacher' and institution_id=(select current_institution_id()))
      or ((select current_profile_role())='institution_admin' and institution_id=(select current_institution_id()))
    ))
  );

drop policy if exists practice_questions_insert_scope on public.practice_questions;
create policy practice_questions_insert_scope on public.practice_questions
  for insert to authenticated with check (
    (select is_super_admin())
    or (created_by=(select auth.uid()) and (select current_profile_role())='teacher'
        and institution_id=(select current_institution_id()) and status in ('draft','review'))
    or ((select current_profile_role())='institution_admin'
        and institution_id=(select current_institution_id()) and status in ('draft','review'))
  );

drop policy if exists practice_questions_update_scope on public.practice_questions;
create policy practice_questions_update_scope on public.practice_questions
  for update to authenticated
  using (
    (select is_super_admin())
    or (created_by=(select auth.uid()) and (select current_profile_role())='teacher' and institution_id=(select current_institution_id()))
    or ((select current_profile_role())='institution_admin' and institution_id=(select current_institution_id()))
  )
  with check (
    (select is_super_admin())
    or (created_by=(select auth.uid()) and (select current_profile_role())='teacher'
        and institution_id=(select current_institution_id()) and status in ('draft','review'))
    or ((select current_profile_role())='institution_admin'
        and institution_id=(select current_institution_id()) and status in ('draft','review'))
  );

drop policy if exists practice_questions_delete_scope on public.practice_questions;
create policy practice_questions_delete_scope on public.practice_questions
  for delete to authenticated using (
    (select is_super_admin())
    or (created_by=(select auth.uid()) and (select current_profile_role())='teacher' and institution_id=(select current_institution_id()))
    or ((select current_profile_role())='institution_admin' and institution_id=(select current_institution_id()))
  );

drop policy if exists review_cards_select_scope on public.review_cards;
create policy review_cards_select_scope on public.review_cards
  for select to anon, authenticated using (status='published' or ((select auth.uid()) is not null and (select is_super_admin())));
