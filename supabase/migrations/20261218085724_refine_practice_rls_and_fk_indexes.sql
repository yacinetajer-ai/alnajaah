-- Tighten the practice content policies and cover all foreign-key access paths.
drop policy if exists practice_questions_read_published on public.practice_questions;
drop policy if exists practice_questions_manage_own_drafts on public.practice_questions;
create policy practice_questions_select_scope on public.practice_questions
  for select to anon, authenticated using (
    (status='published' and (institution_id is null or institution_id=current_institution_id()))
    or (auth.uid() is not null and (
      is_super_admin()
      or (created_by=auth.uid() and current_profile_role()='teacher' and institution_id=current_institution_id())
      or (current_profile_role()='institution_admin' and institution_id=current_institution_id())
    ))
  );
create policy practice_questions_insert_scope on public.practice_questions
  for insert to authenticated with check (
    is_super_admin()
    or (created_by=auth.uid() and current_profile_role()='teacher'
        and institution_id=current_institution_id() and status in ('draft','review'))
    or (current_profile_role()='institution_admin'
        and institution_id=current_institution_id() and status in ('draft','review'))
  );
create policy practice_questions_update_scope on public.practice_questions
  for update to authenticated
  using (
    is_super_admin()
    or (created_by=auth.uid() and current_profile_role()='teacher' and institution_id=current_institution_id())
    or (current_profile_role()='institution_admin' and institution_id=current_institution_id())
  )
  with check (
    is_super_admin()
    or (created_by=auth.uid() and current_profile_role()='teacher'
        and institution_id=current_institution_id() and status in ('draft','review'))
    or (current_profile_role()='institution_admin'
        and institution_id=current_institution_id() and status in ('draft','review'))
  );
create policy practice_questions_delete_scope on public.practice_questions
  for delete to authenticated using (
    is_super_admin()
    or (created_by=auth.uid() and current_profile_role()='teacher' and institution_id=current_institution_id())
    or (current_profile_role()='institution_admin' and institution_id=current_institution_id())
  );

drop policy if exists review_cards_read_published on public.review_cards;
drop policy if exists review_cards_manage on public.review_cards;
create policy review_cards_select_scope on public.review_cards
  for select to anon, authenticated using (status='published' or (auth.uid() is not null and is_super_admin()));
create policy review_cards_insert_super_admin on public.review_cards
  for insert to authenticated with check (is_super_admin());
create policy review_cards_update_super_admin on public.review_cards
  for update to authenticated using (is_super_admin()) with check (is_super_admin());
create policy review_cards_delete_super_admin on public.review_cards
  for delete to authenticated using (is_super_admin());

create index if not exists practice_questions_subject_fk_idx on public.practice_questions(subject_id);
create index if not exists practice_questions_lesson_fk_idx on public.practice_questions(lesson_id);
create index if not exists practice_questions_institution_fk_idx on public.practice_questions(institution_id);
create index if not exists practice_questions_created_by_fk_idx on public.practice_questions(created_by);
create index if not exists practice_questions_reviewed_by_fk_idx on public.practice_questions(reviewed_by);
create index if not exists practice_attempt_answers_question_fk_idx on public.practice_attempt_answers(question_id);
create index if not exists review_cards_subject_fk_idx on public.review_cards(subject_id);
create index if not exists review_cards_lesson_fk_idx on public.review_cards(lesson_id);
create index if not exists review_cards_created_by_fk_idx on public.review_cards(created_by);
create index if not exists review_cards_reviewed_by_fk_idx on public.review_cards(reviewed_by);
create index if not exists student_review_schedule_card_fk_idx on public.student_review_schedule(card_id);
create index if not exists student_skill_mastery_subject_fk_idx on public.student_skill_mastery(subject_id);
create index if not exists student_study_plan_items_subject_fk_idx on public.student_study_plan_items(subject_id);
create index if not exists student_study_plan_items_source_attempt_fk_idx on public.student_study_plan_items(source_attempt_id);
