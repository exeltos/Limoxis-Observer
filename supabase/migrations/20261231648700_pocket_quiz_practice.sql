-- Κάρτες τσέπης: «Τεστ δοκιμής» για τον ιδιοκτήτη της πλατφόρμας (owner, 06/12/2026). Δεν είναι εργαζόμενος του
-- νοσοκομείου, οπότε το τεστ του δεν γράφεται: παίρνει τις ίδιες ερωτήσεις, βλέπει βαθμό και σωστά/λάθη, χωρίς
-- πρόγραμμα, ανάθεση ή πιστοποιητικό. Για τα μέλη του νοσοκομείου δεν αλλάζει τίποτα.
create or replace function private.pocket_card_quiz_practice(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce((select p.is_platform_owner from public.profiles p where p.id = auth.uid()), false)
     and not exists (select 1 from public.organization_members om
                      where om.user_id = auth.uid() and om.organization_id = p_organization_id and om.status = 'active');
$function$;

create or replace function private.pocket_card_quiz_caller(p_organization_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or p_organization_id is null or private.password_change_pending() then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.organization_members om
                  where om.user_id = auth.uid() and om.organization_id = p_organization_id and om.status = 'active')
     and not private.pocket_card_quiz_practice(p_organization_id) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if 'training' = any (coalesce(private.org_disabled_modules(p_organization_id), '{}'::text[])) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
end
$function$;

create or replace function private.pocket_card_quiz_start(p_organization_id uuid, p_card_key text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_program_id uuid;
begin
  perform private.pocket_card_quiz_caller(p_organization_id);
  -- Τεστ δοκιμής: οι ίδιες ερωτήσεις, χωρίς πρόγραμμα και χωρίς ιστορικό στο νοσοκομείο.
  if private.pocket_card_quiz_practice(p_organization_id) then
    if not exists (select 1 from private.pocket_card_quizzes c where c.card_key = p_card_key) then
      raise exception 'POCKET_QUIZ_NOT_AVAILABLE';
    end if;
    return jsonb_build_object(
      'practice', true,
      'passScore', 75,
      'questions', (select jsonb_agg(jsonb_build_object('key', q.question_key, 'text', q.text_el, 'textEn', q.text_en,
        'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text_el, 'textEn', o.text_en) order by random())
                      from private.pocket_card_quiz_options o where o.question_key = q.question_key)) order by random())
      from private.pocket_card_quiz_questions q where q.card_key = p_card_key),
      'attempts', '[]'::jsonb,
      'certificate', null);
  end if;
  v_program_id := private.pocket_card_quiz_program(p_organization_id, p_card_key);
  if exists (select 1 from public.training_programs p where p.id = v_program_id and p.status = 'cancelled') then
    raise exception 'POCKET_QUIZ_NOT_AVAILABLE';
  end if;
  return jsonb_build_object(
    'programKey', (select p.program_key from public.training_programs p where p.id = v_program_id),
    'passScore', (select coalesce(p.pass_score, 75) from public.training_programs p where p.id = v_program_id),
    'questions', (select jsonb_agg(jsonb_build_object('key', q.question_key, 'text', q.text_el, 'textEn', q.text_en,
        'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text_el, 'textEn', o.text_en) order by random())
                      from private.pocket_card_quiz_options o where o.question_key = q.question_key)) order by random())
      from private.pocket_card_quiz_questions q where q.card_key = p_card_key)
  ) || private.pocket_card_quiz_history(v_program_id);
end
$function$;

create or replace function private.pocket_card_quiz_submit(p_organization_id uuid, p_card_key text, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_program public.training_programs%rowtype;
  v_employee public.employees%rowtype;
  v_now timestamptz := now();
  v_today date := (now() at time zone 'Europe/Athens')::date;
  v_total integer;
  v_answered integer;
  v_correct integer;
  v_score integer;
  v_passed boolean;
  v_id uuid;
  v_key text;
  v_certificate text;
  v_practice boolean;
begin
  perform private.pocket_card_quiz_caller(p_organization_id);
  v_practice := private.pocket_card_quiz_practice(p_organization_id);
  if not v_practice then
    select * into v_program from public.training_programs p where p.id = private.pocket_card_quiz_program(p_organization_id, p_card_key);
    if v_program.status = 'cancelled' then raise exception 'POCKET_QUIZ_NOT_AVAILABLE'; end if;
  end if;
  if jsonb_typeof(coalesce(p_answers, 'null'::jsonb)) <> 'object' then raise exception 'POCKET_QUIZ_INCOMPLETE' using errcode = '22023'; end if;

  -- Κάθε ερώτηση με μία από τις δικές της επιλογές.
  select count(*), count(o.id), count(o.id) filter (where o.correct) into v_total, v_answered, v_correct
    from private.pocket_card_quiz_questions q
    left join private.pocket_card_quiz_options o on o.question_key = q.question_key
      and o.id::text = p_answers ->> q.question_key
   where q.card_key = p_card_key;
  if v_total = 0 or v_answered < v_total then raise exception 'POCKET_QUIZ_INCOMPLETE' using errcode = '22023'; end if;
  v_score := round(100.0 * v_correct / v_total);
  v_passed := v_score >= coalesce(v_program.pass_score, 75);

  -- Τεστ δοκιμής: ο βαθμός και τα σωστά/λάθη, χωρίς καταγραφή και χωρίς πιστοποιητικό.
  if v_practice then
    return jsonb_build_object('practice', true, 'score', v_score, 'passed', v_passed, 'correct', v_correct, 'total', v_total,
      'results', (select jsonb_object_agg(q.question_key, coalesce(o.correct, false))
                  from private.pocket_card_quiz_questions q
                  left join private.pocket_card_quiz_options o on o.question_key = q.question_key and o.id::text = p_answers ->> q.question_key
                 where q.card_key = p_card_key)
    ) || jsonb_build_object('attempts', '[]'::jsonb, 'certificate', null);
  end if;

  select * into v_employee from public.employees e
   where e.organization_id = p_organization_id and e.user_id = auth.uid()
   order by e.updated_at desc limit 1;

  v_key := 'PC-' || upper(p_card_key) || '-' || to_char(v_now at time zone 'Europe/Athens', 'YYYYMMDDHH24MISS') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  insert into public.training_assignments(organization_id, assignment_key, program_id, employee_id, employee_code, employee_name, department_name,
    department_id, employee_user_id, account_linked, manual_entry, assigned_date, status, assessment_submitted_at, assessment_review_status,
    score, competent, completed_date, completion_confirmed_at, created_by, updated_by)
  values (p_organization_id, v_key, v_program.id, v_employee.id, v_employee.employee_code,
    nullif(btrim(coalesce(v_employee.last_name, '') || ' ' || coalesce(v_employee.first_name, '')), ''), v_employee.department_name,
    v_employee.department_id, auth.uid(), true, false, v_today, 'completed', v_now, 'not_required',
    v_score, v_passed, v_today, v_now, auth.uid(), auth.uid())
  returning id into v_id;

  insert into public.training_assessment_answers(organization_id, assignment_id, question_key, answer_kind, answer_text, awarded_points, created_by, updated_by)
  select p_organization_id, v_id, q.question_key, 'text', o.text_el, case when o.correct then 1 else 0 end, auth.uid(), auth.uid()
    from private.pocket_card_quiz_questions q
    join private.pocket_card_quiz_options o on o.question_key = q.question_key and o.id::text = p_answers ->> q.question_key
   where q.card_key = p_card_key;

  if v_passed then
    v_certificate := private.training_issue_certificate(v_id, v_now);
    update public.training_certificates c set issuer = 'Νοσηλευτική Διεύθυνση' where c.assignment_id = v_id;
  end if;

  return jsonb_build_object('score', v_score, 'passed', v_passed, 'correct', v_correct, 'total', v_total,
    'results', (select jsonb_object_agg(q.question_key, coalesce(o.correct, false))
                  from private.pocket_card_quiz_questions q
                  left join private.pocket_card_quiz_options o on o.question_key = q.question_key and o.id::text = p_answers ->> q.question_key
                 where q.card_key = p_card_key)
  ) || private.pocket_card_quiz_history(v_program.id);
end
$function$;
