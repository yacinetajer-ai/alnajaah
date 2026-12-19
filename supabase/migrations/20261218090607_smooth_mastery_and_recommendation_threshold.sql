CREATE OR REPLACE FUNCTION public.submit_practice_attempt(p_answers jsonb, p_mode text DEFAULT 'practice'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
      <> jsonb_array_length(p_answers) then raise except¶»§q«^uÍÑ}ÁÉ…Ñ¥•‘}…Ğõ¹½Ü ¤±ÕÁ‘…Ñ•‘}…Ğõ¹½Ü ¤ì((€€€¥˜Ù}•Ù¥‘•¹”øôÌ…¹Ù}Í­¥±±}Í½É”ğÀ¸ØÑ¡•¸(€€€€€¥¹Í•ÉĞ¥¹Ñ¼ÁÕ‰±¥Œ¹ÍÑÕ‘•¹Ñ}ÍÑÕ‘å}Á±…¹}¥Ñ•µÌ¡ÍÑÕ‘•¹Ñ}¥±ÍÕ‰©•Ñ}¥±Í­¥±±}½‘”±Ñ¥Ñ±”±‘•ÍÉ¥ÁÑ¥½¸±Í½ÕÉ•}…ÑÑ•µÁÑ}¥±ÁÉ¥½É¥Ñä±‘Õ•}…Ğ¤(€€€€€Í•±•ĞÙ}ÍÑÕ‘•¹Ñ}¥±Ù}ÅÕ•ÍÑ¥½¸¹ÍÕ‰©•Ñ}¥±Ù}ÅÕ•ÍÑ¥½¸¹Í­¥±±}½‘”°(€€€€€€€€ŸfbÇbŸb³bçb¤ƒffbŸbÇb¤è€ññÙ}ÅÕ•ÍÑ¥½¸¹Í­¥±±}±…‰•°°(€€€€€€€€Ÿb«f?bãfbÄƒbŸfb—b³bŸb£bŸb¨ƒbŸffb×b·b·b¤ƒb«bÇbŸffƒb×bçf#b£bŸb¨ƒff(ƒfbÃfƒbŸfffbŸbÇb¤¸ƒbÇbŸb³bäƒbŸfb¿bÇbÌƒb¯fƒbbçb¼ƒbŸfb«b¿bÇf+b ¸œ°(€€€€€€€Ù}…ÑÑ•µÁĞ¹¥°Ä±¹½Ü ¤(€€€€€İ¡•É”¹½Ğ•á¥ÍÑÌ¡Í•±•Ğ€Ä™É½´ÁÕ‰±¥Œ¹ÍÑÕ‘•¹Ñ}ÍÑÕ‘å}Á±…¹}¥Ñ•µÌÀ(€€€€€€€İ¡•É”À¹ÍÑÕ‘•¹Ñ}¥õÙ}ÍÑÕ‘•¹Ñ}¥…¹À¹ÍÕ‰©•Ñ}¥õÙ}ÅÕ•ÍÑ¥½¸¹ÍÕ‰©•Ñ}¥(€€€€€€€€€…¹À¹Í­¥±±}½‘”õÙ}ÅÕ•ÍÑ¥½¸¹Í­¥±±}½‘”…¹À¹ÍÑ…ÑÕÌ¥¸€ Á•¹‘¥¹œœ°¥¹}ÁÉ½É•ÍÌœ¤¤ì(€€€•¹¥˜ì(€•¹¥˜ì((€É•ÑÕÉ¸©Í½¹‰}‰Õ¥±‘}½‰©•Ğ …ÑÑ•µÁÑ}¥œ±Ù}…ÑÑ•µÁĞ¹¥°ÍÑÕ‘•¹Ñ}¥œ±Ù}ÍÑÕ‘•¹Ñ}¥°(€€€€Á•¹‘¥¹}É•Ù¥•İ}½Õ¹Ğœ±Ù}Á•¹‘¥¹œ°É…‘•‘}½Õ¹Ğœ±Ù}É…‘•°½ÉÉ•Ñ}½Õ¹Ğœ±Ù}½ÉÉ•Ğ°(€€€€Í½É”œ±Ù}Í½É”°ÍÑ…ÑÕÌœ±Ù}ÍÑ…ÑÕÌ¤ì)•¹ì(‘™Õ¹Ñ¥½¸(ì(