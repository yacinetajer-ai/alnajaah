-- Additive learning engine foundation. No existing records are modified or removed.
create table if not exists public.practice_questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  lesson_id uuid references public.lessons(id) on delete set null,
  institution_id uuid references public.institutions(id) on delete cascade,
  skill_code text not null,
  skill_label text not null,
  difficulty smallint not null default 2 check (difficulty between 1 and 3),
  question_type text not null check (question_type in ('multiple_choice','true_false','short_answer','essay')),
  prompt text not null check (length(btrim(prompt)) between 5 and 6000),
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options)='array'),
  source_label text,
  status text not null default 'draft' check (status in ('draft','review','published','rejected')),
  created_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.practice_answer_keys (
  question_id uuid primary key references public.practice_questions(id) on delete cascade,
  correct_answer jsonb not null,
  explanation text not null default '',
  grading_rubric jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  mode text not null default 'practice' check (mode in ('practice','diagnostic','bem_simulation')),
  status text not null default 'submitted' check (status in ('in_progress','submitted','needs_review')),
  total_questions integer not null default 0 check (total_questions between 0 and 50),
  objective_questions integer not null default 0,
  correct_count integer not null default 0,
  pending_review_count integer not null default 0,
  score numeric(5,2),
  started_at timestamptz not null default now(),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.practice_attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.practice_attempts(id) on delete cascade,
  question_id uuid not null references public.practice_questions(id) on delete restrict,
  response jsonb,
  is_correct boolean,
  points numeric(6,2),
  feedback text not null default '',
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

create table if not exists public.student_skill_mastery (
  student_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  skill_code text not null,
  skill_label text not null,
  mastery_score numeric(5,4) not null default 0 check (mastery_score between 0 and 1),
  evidence_count integer not null default 0 check (evidence_count >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  confidence numeric(5,4) not null default 0 check (confidence between 0 and 1),
  last_practiced_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (student_id, subject_id, skill_code)
);

create table if not exists public.student_study_plan_items (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  skill_code text not null,
  title text not null,
  description text not null default '',
  source_attempt_id uuid references public.practice_attempts(id) on delete set null,
  priority smallint not null default 2 check (priority between 1 and 3),
  status text not null default 'pending' check (status in ('pending','in_progress','completed','dismissed')),
  due_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.review_cards (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  lesson_id uuid references public.lessons(id) on delete set null,
  skill_code text,
  card_type text not null default 'question' check (card_type in ('question','definition','law','date','term')),
  front text not null check (length(btrim(front)) between 2 and 3000),
  back text not null check (length(btrim(back)) between 1 and 5000),
  source_label text,
  status text not null default 'draft' check (status in ('draft','review','published','rejected')),
  created_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.student_review_schedule (
  student_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.review_cards(id) on delete cascade,
  due_at timestamptz not null default now(),
  interval_days integer not null default 0 check (interval_days >= 0),
  ease_factor numeric(4,2) not null default 2.50 check (ease_factor between 1.30 and 3.00),
  repetitions integer not null default 0 check (repetitions >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  last_grade smallint check (last_grade between 0 and 5),
  last_reviewed_at timestamptz,
  primary key (student_id, card_id)
);

create index if not exists practice_questions_published_filter_idx
  on public.practice_questions(subject_id, difficulty, created_at desc) where status='published';
create index if not exists practice_questions_skill_idx
  on public.practice_questions(subject_id, skill_code) where status='published';
create index if not exists practice_attempts_student_date_idx
  on public.practice_attempts(student_id, submitted_at desc);
create index if not exists practice_answers_attempt_idx
  on public.practice_attempt_answers(attempt_id);
create index if not exists study_plan_due_idx
  on public.student_study_plan_items(student_id, status, due_at);
create index if not exists review_cards_published_subject_idx
  on public.review_cards(subject_id, created_at desc) where status='published';
create index if not exists review_schedule_due_idx
  on public.student_review_schedule(student_id, due_at);

alter table public.practice_questions enable row level security;
alter table public.practice_answer_keys enable row level security;
alter table public.practice_attempts enable row level security;
alter table public.practice_attempt_answers enable row level security;
alter table public.student_skill_mastery enable row level security;
alter table public.student_study_plan_items enable row level security;
alter table public.review_cards enable row level security;
alter table public.student_review_schedule enable row level security;

drop policy if exists practice_questions_read_published on public.practice_questions;
create policy practice_questions_read_published on public.practice_questions
  for select to anon, authenticated using (
    status='published' and (institution_id is null or institution_id=current_institution_id())
  );
drop policy if exists practice_questions_manage_own_drafts on public.practice_questions;
create policy practice_questions_manage_own_drafts on public.practice_questions
  for all to authenticated using (
    is_super_admin()
    or (created_by=auth.uid() and current_profile_role()='teacher' and institution_id=current_institution_id())
    or (current_profile_role()='institution_admin' and institution_id=current_institution_id())
  ) with check (
    is_super_admin()
    or (created_by=auth.uid() and current_profile_role()='teacher' and institution_id=current_institution_id() and status in ('draft','review'))
    or (current_profile_role()='institution_admin' and institution_id=current_institution_id())
  );

drop policy if exists practice_attempts_read_own on public.practice_attempts;
create policy practice_attempts_read_own on public.practice_attempts
  for select to authenticated using (student_id=auth.uid() or is_super_admin());
drop policy if exists practice_answers_read_own on public.practice_attempt_answers;
create policy practice_answers_read_own on public.practice_attempt_answers
  for select to authenticated using (
    exists(select 1 from public.practice_attempts a where a.id=attempt_id and (a.student_id=auth.uid() or is_super_admin()))
  );

drop policy if exists skill_mastery_read_own on public.student_skill_mastery;
create policy skill_mastery_read_own on public.student_skill_mastery
  for select to authenticated using (student_id=auth.uid() or is_super_admin());
drop policy if exists study_plan_read_own on public.student_study_plan_items;
create policy study_plan_read_own on public.student_study_plan_items
  for select to authenticated using (student_id=auth.uid() or is_super_admin());

drop policy if exists review_cards_read_published on public.review_cards;
create policy review_cards_read_published on public.review_cards
  for select to anon, authenticated using (
    status='published' and (subject_id in (select id from public.subjects where is_active))
  );
drop policy if exists review_cards_manage on public.review_cards;
create policy review_cards_manage on public.review_cards
  for all to authenticated using (
    is_super_admin()
    or (created_by=auth.uid() and current_profile_role()='teacher')
    or (current_profile_role()='institution_admin')
  ) with check (
    is_super_admin()
    or (created_by=auth.uid() and current_profile_role()='teacher' and status in ('draft','review'))
    or current_profile_role()='institution_admin'
  );

drop policy if exists review_schedule_read_own on public.student_review_schedule;
create policy review_schedule_read_own on public.student_review_schedule
  for select to authenticated using (student_id=auth.uid() or is_super_admin());

-- Correct answers are never selectable through the public client API.
revoke all on public.practice_answer_keys from anon, authenticated;
grant all on public.practice_answer_keys to service_role;
revoke insert, update, delete on public.practice_attempts, public.practice_attempt_answers,
  public.student_skill_mastery, public.student_study_plan_items, public.student_review_schedule
  from anon, authenticated;
grant select on public.practice_questions, public.practice_attempts, public.practice_attempt_answers,
  public.student_skill_mastery, public.student_study_plan_items, public.review_cards,
  public.student_review_schedule to anon, authenticated;
grant select, insert, update, delete on public.practice_questions, public.review_cards to authenticated;

create or replace function public.submit_practice_attempt(p_answers jsonb, p_mode text default 'practice')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_attempt_id uuid;
  v_item jsonb;
  v_question public.practice_questions%rowtype;
  v_key public.practice_answer_keys%rowtype;
  v_response jsonb;
  v_correct boolean;
  v_total integer := 0;
  v_auto integer := 0;
  v_correct_count integer := 0;
  v_pending integer := 0;
  v_details jsonb := '[]'::jsonb;
  v_score numeric(5,2);
  v_skill record;
  v_old_count integer;
  v_old_correct integer;
  v_new_count integer;
  v_new_correct integer;
begin
  if v_uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select role into v_role from public.profiles where id=v_uid and is_active=true;
  if v_role is distinct from 'student' then raise exception 'active_student_required' using errcode='42501'; end if;
  if p_mode is null or p_mode not in ('practice','diagnostic','bem_simulation') then raise exception 'invalid_attempt_mode'; end if;
  if jsonb_typeof(p_answers) is distinct from 'array'
     or jsonb_array_length(p_answers)<1 or jsonb_array_length(p_answers)>50 then
    raise exception 'answers_must_contain_1_to_50_items';
  end if;
  if (select count(distinct (x->>'question_id')) from jsonb_array_elements(p_answers) x)
      <> jsonb_array_length(p_answers) then raise exception 'duplicate_question'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_answers) x
    where not exists (
      select 1 from public.practice_questions q
      join public.practice_answer_keys k on k.question_id=q.id
      where q.id=(x->>'question_id')::uuid and q.status='published'
        and (q.institution_id is null or q.institution_id=(select institution_id from public.profiles where id=v_uid))
    )
  ) then raise exception 'question_not_available'; end if;

  insert into public.practice_attempts(student_id,mode,status,total_questions,started_at,submitted_at)
  values(v_uid,p_mode,'in_progress',jsonb_array_length(p_answers),now(),now())
  returning id into v_attempt_id;

  for v_item in select value from jsonb_array_elements(p_answers)
  loop
    select * into v_question from public.practice_questions
    where id=(v_item->>'question_id')::uuid and status='published';
    select * into v_key from public.practice_answer_keys where question_id=v_question.id;
    v_response := v_item->'response';
    v_correct := null;
    if v_question.question_type in ('multiple_choice','true_false') then
      v_correct := coalesce(v_response = v_key.correct_answer,false);
      v_auto := v_auto + 1;
      if v_correct then v_correct_count := v_correct_count + 1; end if;
    else
      v_pending := v_pending + 1;
    end if;
    insert into public.practice_attempt_answers(attempt_id,question_id,response,is_correct,points,feedback)
    values(
      v_attempt_id,v_question.id,v_response,v_correct,
      case when v_correct is null then null when v_correct then 1 else 0 end,
      case when v_correct is null then 'إجابتك محفوظة وتحتاج إلى مراجعة الأستاذ.'
           when v_correct then 'إجابة صحيحة. '||coalesce(v_key.explanation,'')
           else 'ليست الإجابة الصحيحة. '||coalesce(v_key.explanation,'') end
    );
    v_details := v_details || jsonb_build_array(jsonb_build_object(
      'question_id',v_question.id,'is_correct',v_correct,'pending_review',(v_correct is null),
      'explanation',v_key.explanation,'correct_answer',case when v_correct is null then null else v_key.correct_answer end
    ));
    v_total := v_total + 1;
  end loop;

  v_score := case when v_auto>0 then round((v_correct_count::numeric/v_auto)*100,2) else null end;
  update public.practice_attempts
  set status=case when v_pending>0 then 'needs_review' else 'submitted' end,
      objective_questions=v_auto,correct_count=v_correct_count,pending_review_count=v_pending,
      score=v_score,submitted_at=now()
  where id=v_attempt_id;

  for v_skill in
    select q.subject_id,q.skill_code,max(q.skill_label) as skill_label,
           count(*)::integer as evidence_count,count(*) filter(where a.is_correct)::integer as correct_count
    from public.practice_attempt_answers a
    join public.practice_questions q on q.id=a.question_id
    where a.attempt_id=v_attempt_id and a.is_correct is not null and q.skill_code is not null
    group by q.subject_id,q.skill_code
  loop
    insert into public.student_skill_mastery(student_id,subject_id,skill_code,skill_label,mastery_score,evidence_count,correct_count,confidence,last_practiced_at,updated_at)
    values(v_uid,v_skill.subject_id,v_skill.skill_code,v_skill.skill_label,
      v_skill.correct_count::numeric/nullif(v_skill.evidence_count,0),v_skill.evidence_count,v_skill.correct_count,
      least(0.95,1-exp(-v_skill.evidence_count::numeric/5)),now(),now())
    on conflict(student_id,subject_id,skill_code) do update set
      mastery_score=((student_skill_mastery.mastery_score*student_skill_mastery.evidence_count)+excluded.correct_count)
                    /nullif(student_skill_mastery.evidence_count+excluded.evidence_count,0),
      evidence_count=student_skill_mastery.evidence_count+excluded.evidence_count,
      correct_count=student_skill_mastery.correct_count+excluded.correct_count,
      skill_label=excluded.skill_label,
      confidence=least(0.95,1-exp(-(student_skill_mastery.evidence_count+excluded.evidence_count)::numeric/5)),
      last_practiced_at=now(),updated_at=now();

    if v_skill.correct_count::numeric/nullif(v_skill.evidence_count,0) < 0.6 then
      insert into public.student_study_plan_items(student_id,subject_id,skill_code,title,description,source_attempt_id,priority,due_at)
      select v_uid,v_skill.subject_id,v_skill.skill_code,'مراجعة مهارة: '||v_skill.skill_label,
        'أعد مراجعة الدرس المرتبط ثم أجب عن تمارين إضافية. هذه التوصية مبنية على إجاباتك الصحيحة والخاطئة.',
        v_attempt_id,1,now()
      where not exists(select 1 from public.student_study_plan_items p where p.student_id=v_uid
        and p.subject_id=v_skill.subject_id and p.skill_code=v_skill.skill_code and p.status in ('pending','in_progress'));
    end if;
  end loop;

  return jsonb_build_object('attempt_id',v_attempt_id,'total_questions',v_total,
    'objective_questions',v_auto,'correct_count',v_correct_count,'pending_review_count',v_pending,
    'score',v_score,'status',case when v_pending>0 then 'needs_review' else 'submitted' end,'answers',v_details);
end;
$$;

create or replace function public.review_practice_card(p_card_id uuid,p_grade smallint)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_schedule public.student_review_schedule%rowtype;
  v_interval integer;
  v_repetitions integer;
  v_lapses integer;
  v_ease numeric(4,2);
  v_due timestamptz;
begin
  if v_uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select role into v_role from public.profiles where id=v_uid and is_active=true;
  if v_role is distinct from 'student' then raise exception 'active_student_required' using errcode='42501'; end if;
  if p_grade is null or p_grade<0 or p_grade>5 then raise exception 'grade_must_be_between_0_and_5'; end if;
  if not exists(select 1 from public.review_cards where id=p_card_id and status='published') then
    raise exception 'review_card_not_available';
  end if;
  select * into v_schedule from public.student_review_schedule
  where student_id=v_uid and card_id=p_card_id for update;
  v_repetitions:=coalesce(v_schedule.repetitions,0);
  v_lapses:=coalesce(v_schedule.lapses,0);
  v_ease:=coalesce(v_schedule.ease_factor,2.50);
  if p_grade<3 then
    v_interval:=1; v_repetitions:=0; v_lapses:=v_lapses+1;
    v_ease:=greatest(1.30,v_ease-0.20);
  else
    v_interval:=case when v_repetitions=0 then 1 when v_repetitions=1 then 6
      else greatest(1,round(coalesce(v_schedule.interval_days,1)*v_ease)::integer) end;
    v_repetitions:=v_repetitions+1;
    v_ease:=least(3.00,greatest(1.30,v_ease+(0.10-(5-p_grade)*(0.08+(5-p_grade)*0.02))));
  end if;
  v_due:=now()+make_interval(days=>v_interval);
  insert into public.student_review_schedule(student_id,card_id,due_at,interval_days,ease_factor,repetitions,lapses,last_grade,last_reviewed_at)
  values(v_uid,p_card_id,v_due,v_interval,v_ease,v_repetitions,v_lapses,p_grade,now())
  on conflict(student_id,card_id) do update set due_at=excluded.due_at,interval_days=excluded.interval_days,
    ease_factor=excluded.ease_factor,repetitions=excluded.repetitions,lapses=excluded.lapses,
    last_grade=excluded.last_grade,last_reviewed_at=excluded.last_reviewed_at;
  return jsonb_build_object('card_id',p_card_id,'due_at',v_due,'interval_days',v_interval,
    'ease_factor',v_ease,'repetitions',v_repetitions,'lapses',v_lapses);
end;
$$;

revoke all on function public.submit_practice_attempt(jsonb,text) from public,anon;
revoke all on function public.review_practice_card(uuid,smallint) from public,anon;
grant execute on function public.submit_practice_attempt(jsonb,text) to authenticated;
grant execute on function public.review_practice_card(uuid,smallint) to authenticated;

create or replace function public.admin_create_practice_question(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_subject uuid;
  v_lesson uuid;
  v_type text;
  v_options jsonb;
  v_answer jsonb;
begin
  if not is_super_admin() then raise exception 'super_admin_required' using errcode='42501'; end if;
  if not exists(select 1 from public.profiles where id=auth.uid() and is_active=true) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  v_subject:=(p_payload->>'subject_id')::uuid;
  v_lesson:=nullif(p_payload->>'lesson_id','')::uuid;
  v_type:=p_payload->>'question_type';
  v_options:=coalesce(p_payload->'options','[]'::jsonb);
  v_answer:=p_payload->'correct_answer';
  if not exists(select 1 from public.subjects where id=v_subject and is_active=true) then
    raise exception 'active_subject_required';
  end if;
  if v_lesson is not null and not exists(select 1 from public.lessons where id=v_lesson and subject_id=v_subject) then
    raise exception 'lesson_subject_mismatch';
  end if;
  if v_type is null or v_type not in ('multiple_choice','true_false','short_answer','essay') then raise exception 'invalid_question_type'; end if;
  if v_type='multiple_choice' then
    if jsonb_typeof(v_options) is distinct from 'array' then raise exception 'multiple_choice_options_must_be_an_array'; end if;
    if jsonb_array_length(v_options)<2 or jsonb_array_length(v_options)>6 then raise exception 'multiple_choice_requires_2_to_6_options'; end if;
    if not exists(select 1 from jsonb_array_elements(v_options) o where o->'value'=v_answer) then
      raise exception 'answer_must_match_one_option';
    end if;
  end if;
  if v_type='true_false' and (v_answer is null or v_answer not in ('true'::jsonb,'false'::jsonb)) then
    raise exception 'true_false_answer_must_be_boolean';
  end if;
  insert into public.practice_questions(subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,prompt,options,source_label,status,created_by)
  values(v_subject,v_lesson,btrim(p_payload->>'skill_code'),btrim(p_payload->>'skill_label'),
    coalesce((p_payload->>'difficulty')::smallint,2),v_type,btrim(p_payload->>'prompt'),v_options,
    nullif(btrim(p_payload->>'source_label'),''),'draft',auth.uid())
  returning id into v_id;
  insert into public.practice_answer_keys(question_id,correct_answer,explanation,grading_rubric)
  values(v_id,v_answer,coalesce(p_payload->>'explanation',''),coalesce(p_payload->'grading_rubric','{}'::jsonb));
  return v_id;
end;
$$;

create or replace function public.admin_review_practice_question(p_question_id uuid,p_approve boolean)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_status text;
begin
  if not is_super_admin() then raise exception 'super_admin_required' using errcode='42501'; end if;
  if not exists(select 1 from public.profiles where id=auth.uid() and is_active=true) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  if p_approve and not exists(
    select 1 from public.practice_questions q join public.practice_answer_keys k on k.question_id=q.id
    where q.id=p_question_id and length(btrim(coalesce(q.source_label,'')))>2
  ) then raise exception 'question_requires_source_and_answer_key'; end if;
  v_status:=case when p_approve then 'published' else 'rejected' end;
  update public.practice_questions set status=v_status,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now()
  where id=p_question_id and status in ('draft','review');
  if not found then raise exception 'question_not_reviewable'; end if;
  return v_status;
end;
$$;

revoke all on function public.admin_create_practice_question(jsonb) from public,anon;
revoke all on function public.admin_review_practice_question(uuid,boolean) from public,anon;
grant execute on function public.admin_create_practice_question(jsonb) to authenticated;
grant execute on function public.admin_review_practice_question(uuid,boolean) to authenticated;

create or replace function public.complete_study_plan_item(p_item_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_uid uuid:=auth.uid(); v_role text;
begin
  if v_uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select role into v_role from public.profiles where id=v_uid and is_active=true;
  if v_role is distinct from 'student' then raise exception 'active_student_required' using errcode='42501'; end if;
  update public.student_study_plan_items set status='completed',completed_at=now()
  where id=p_item_id and student_id=v_uid and status in ('pending','in_progress');
  return found;
end;
$$;
revoke all on function public.complete_study_plan_item(uuid) from public,anon;
grant execute on function public.complete_study_plan_item(uuid) to authenticated;

create or replace function public.admin_create_review_card(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid; v_subject uuid; v_lesson uuid;
begin
  if not is_super_admin() then raise exception 'super_admin_required' using errcode='42501'; end if;
  if not exists(select 1 from public.profiles where id=auth.uid() and is_active=true) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  v_subject:=(p_payload->>'subject_id')::uuid;
  v_lesson:=nullif(p_payload->>'lesson_id','')::uuid;
  if not exists(select 1 from public.subjects where id=v_subject and is_active=true) then raise exception 'active_subject_required'; end if;
  if v_lesson is not null and not exists(select 1 from public.lessons where id=v_lesson and subject_id=v_subject) then
    raise exception 'lesson_subject_mismatch';
  end if;
  insert into public.review_cards(subject_id,lesson_id,skill_code,card_type,front,back,source_label,status,created_by)
  values(v_subject,v_lesson,nullif(btrim(p_payload->>'skill_code'),''),coalesce(p_payload->>'card_type','question'),
    btrim(p_payload->>'front'),btrim(p_payload->>'back'),nullif(btrim(p_payload->>'source_label'),''),'draft',auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_review_review_card(p_card_id uuid,p_approve boolean)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_status text;
begin
  if not is_super_admin() then raise exception 'super_admin_required' using errcode='42501'; end if;
  if not exists(select 1 from public.profiles where id=auth.uid() and is_active=true) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  if p_approve and not exists(select 1 from public.review_cards where id=p_card_id and length(btrim(coalesce(source_label,'')))>2) then
    raise exception 'review_card_requires_source';
  end if;
  v_status:=case when p_approve then 'published' else 'rejected' end;
  update public.review_cards set status=v_status,reviewed_by=auth.uid(),reviewed_at=now()
  where id=p_card_id and status in ('draft','review');
  if not found then raise exception 'review_card_not_reviewable'; end if;
  return v_status;
end;
$$;
revoke all on function public.admin_create_review_card(jsonb) from public,anon;
revoke all on function public.admin_review_review_card(uuid,boolean) from public,anon;
grant execute on function public.admin_create_review_card(jsonb) to authenticated;
grant execute on function public.admin_review_review_card(uuid,boolean) to authenticated;
