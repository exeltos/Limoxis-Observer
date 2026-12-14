-- Εκπαιδεύσεις από το FileMaker: ανήκουν στο τμήμα που ήδη γράφουν (ιδιοκτήτης 11/12/2026).
-- Τα προγράμματα που ήρθαν από το FileMaker (program_key 'TRN-FM-…') έχουν το τμήμα τους στο department_id (το τμήμα
-- που τα δημιούργησε, π.χ. ΜΕΘ), όχι στο organizer_department_id, και κανένα δεν έχει created_by_department_manager.
-- Έτσι ο Προϊστάμενος του τμήματος δεν μπορούσε να διορθώσει καμία. Τώρα:
--   1. private.training_program_department(p): το τμήμα ενός προγράμματος τμήματος: coalesce(organizer_department_id,
--      department_id) για όσα έφτιαξε Προϊστάμενος (created_by_department_manager) και για όσα ήρθαν από το FileMaker
--      (program_key 'TRN-FM-%'). Για τα υπόλοιπα (του Γραφείου Εκπαίδευσης, manage_training) null: δεν τα αγγίζει
--      Προϊστάμενος.
--   2. private.training_department_save_program (σώμα του 20261231670600): ο έλεγχος με το τμήμα του 1. Στο πρόγραμμα
--      του FileMaker η αλλαγή αγγίζει μόνο ό,τι στέλνει η φόρμα του τμήματος· μένουν όπως είναι το είδος
--      (delivery_kind), η αξιολόγηση γνώσεων (requires_assessment, pass_score, ερωτήσεις), το υλικό, η αξιολόγηση του
--      εκπαιδευτή, το department_id, το created_by_department_manager και, όταν δεν αλλάζει τμήμα, το owner και το
--      organizer_department_id. Οι αναθέσεις παίρνουν νέα προθεσμία μόνο όταν αλλάξει η προθεσμία του προγράμματος.
--   3. private.training_department_set_participants, private.training_department_amend_files,
--      private.training_department_cancel_program, private.training_department_manages_program (σώματα των
--      20261231670600 και 20261231608000): ο έλεγχος και το «τμήμα των συμμετεχόντων» με το τμήμα του 1.
-- Κανένα update δεδομένων στο training_programs: ο κανόνας ζει στις συναρτήσεις. Μόνο create or replace και grant·
-- κανένα drop, delete ή alter policy. Τα revoke είναι στο τέλος («-- Δικαιώματα εκτέλεσης») και στο
-- docs/sql/training_imported_department_revoke.sql (τα τρέχει ο ιδιοκτήτης).

-- 1. Το τμήμα ενός προγράμματος τμήματος ----------------------------------------------------------------------------
create or replace function private.training_program_department(p public.training_programs)
returns uuid
language sql
immutable
set search_path to ''
as $function$
  select case when coalesce(p.created_by_department_manager, false) or coalesce(p.program_key, '') like 'TRN-FM-%'
    then coalesce(p.organizer_department_id, p.department_id) end
$function$;

comment on function private.training_program_department(public.training_programs) is 'Το τμήμα ενός προγράμματος τμήματος (του Προϊσταμένου ή από το FileMaker): coalesce(organizer_department_id, department_id)· null για τα προγράμματα του Γραφείου Εκπαίδευσης.';

-- 2. Νέο ή αλλαγή προγράμματος τμήματος (και του FileMaker) -----------------------------------------------------------
create or replace function private.training_department_save_program(p_organization_id uuid, p_program jsonb, p_reason text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_key text := nullif(btrim(coalesce(p_program->>'id', '')), '');
  v_department uuid := case when p_program->>'organizerDepartmentId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then (p_program->>'organizerDepartmentId')::uuid end;
  v_department_name text;
  v_existing public.training_programs%rowtype;
  v_program_department uuid;
  v_imported boolean := false;
  v_same_department boolean := true;
  v_title text := left(btrim(coalesce(p_program->>'title', '')), 300);
  v_start date := nullif(left(p_program->>'startDate', 10), '')::date;
  v_due date := nullif(left(p_program->>'dueDate', 10), '')::date;
  v_today date := (now() at time zone 'Europe/Athens')::date;
  v_locked boolean := false;
  v_reason text;
  v_status text;
  v_before jsonb;
  v_after jsonb;
  v_changes jsonb;
  v_id uuid;
begin
  v_membership := private.training_department_guard(p_organization_id);
  if p_program is null or jsonb_typeof(p_program) <> 'object' then
    raise exception 'TRAINING_PROGRAM_INVALID' using errcode = '22023';
  end if;
  -- Χωρίς τμήμα στην κλήση: το μοναδικό τμήμα της συμμετοχής· με περισσότερα (δύο τμήματα), το τμήμα δηλώνεται.
  if v_department is null then
    select min(s.department_id::text)::uuid into v_department from public.organization_member_scopes s
     where s.membership_id = v_membership
    having count(*) = 1;
  end if;
  if not private.training_department_in_scope(v_membership, p_organization_id, v_department) then
    raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
  end if;
  select d.name into v_department_name from public.departments d where d.id = v_department and d.organization_id = p_organization_id;

  if v_title = '' or v_due is null or (v_start is not null and v_due < v_start) then
    raise exception 'TRAINING_PROGRAM_INVALID' using errcode = '22023';
  end if;
  if v_key is null then
    v_key := 'TRN-D-' || replace(gen_random_uuid()::text, '-', '');
  elsif v_key !~ '^[A-Za-z0-9_-]{1,80}$' then
    raise exception 'TRAINING_RECORD_KEY_REQUIRED' using errcode = '22023';
  end if;

  select * into v_existing from public.training_programs p
   where p.organization_id = p_organization_id and p.program_key = v_key
   for update;
  if found then
    -- Μόνο πρόγραμμα τμήματος (του Προϊσταμένου ή από το FileMaker) ενός από τα τμήματα του Προϊσταμένου.
    v_program_department := private.training_program_department(v_existing);
    if v_program_department is null
       or not private.training_department_in_scope(v_membership, p_organization_id, v_program_department) then
      raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
    end if;
    -- Από το FileMaker: αλλάζει μόνο ό,τι στέλνει η φόρμα του τμήματος, τα υπόλοιπα μένουν.
    v_imported := not coalesce(v_existing.created_by_department_manager, false);
    v_same_department := v_department is not distinct from v_program_department;
    -- Ολοκληρωμένο ή ακυρωμένο: μόνο με αιτιολογία (τροποποίηση).
    v_locked := v_existing.status in ('completed', 'cancelled');
    if v_locked then
      v_reason := private.training_amendment_reason(p_reason);
    end if;
  end if;

  -- Η κατάσταση: νέο πρόγραμμα από την ημερομηνία έναρξης· σε αλλαγή Προγραμματισμένο / Ενεργό / Ολοκληρωμένο. Το
  -- ακυρωμένο μένει ακυρωμένο· ποτέ «Ακυρωμένο» από εδώ (training_department_cancel_program).
  v_status := case when v_existing.id is not null and v_existing.status = 'cancelled' then 'cancelled'
    when v_existing.id is not null and p_program->>'status' in ('planned', 'active', 'completed') then p_program->>'status'
    when v_existing.id is not null and v_imported then v_existing.status
    when v_start is not null and v_start > v_today then 'planned' else 'active' end;

  if v_existing.id is null then
    insert into public.training_programs (organization_id, program_key, title, category, method, owner, trainer, audience, description,
      start_date, due_date, valid_months, requires_assessment, pass_score, status, department_id, delivery_kind, start_time, duration_hours,
      location, organizer_department_id, created_by_department_manager, feedback_template_key, feedback_title_el, feedback_title_en)
    values (p_organization_id, v_key, v_title, nullif(left(btrim(coalesce(p_program->>'category', '')), 60), ''),
      nullif(left(btrim(coalesce(p_program->>'method', '')), 60), ''), v_department_name,
      nullif(left(btrim(coalesce(p_program->>'trainer', '')), 200), ''),
      coalesce(nullif(left(btrim(coalesce(p_program->>'audience', '')), 300), ''), v_department_name),
      nullif(left(btrim(coalesce(p_program->>'description', '')), 5000), ''), v_start, v_due,
      case when btrim(coalesce(p_program->>'validMonths', '')) ~ '^[0-9]{1,3}$' and (p_program->>'validMonths')::integer between 1 and 600
        then (p_program->>'validMonths')::integer end,
      false, null, v_status, v_department, 'intra_department',
      case when btrim(coalesce(p_program->>'startTime', '')) ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' then btrim(p_program->>'startTime')::time end,
      case when btrim(coalesce(p_program->>'durationHours', '')) ~ '^[0-9]{1,4}([.,][0-9]+)?$' and replace(btrim(p_program->>'durationHours'), ',', '.')::numeric > 0
        then replace(btrim(p_program->>'durationHours'), ',', '.')::numeric end,
      nullif(left(btrim(coalesce(p_program->>'location', '')), 200), ''), v_department, true,
      'TRAINER-FEEDBACK-DEFAULT', null, null)
    returning id into v_id;
    -- Η αξιολόγηση του εκπαιδευτή: οι ερωτήσεις του προτύπου του νοσοκομείου, ή του προτύπου της εφαρμογής που στέλνει ο client.
    insert into public.training_program_feedback_questions (organization_id, program_id, question_key, position, label_el, label_en)
    select p_organization_id, v_id, q.question_key, q.position, q.label_el, q.label_en
      from public.training_feedback_template_questions q
      join public.training_feedback_templates t on t.id = q.template_id
     where t.organization_id = p_organization_id and t.template_key = 'TRAINER-FEEDBACK-DEFAULT';
    if not found and jsonb_typeof(p_program->'trainerFeedbackTemplate'->'questions') = 'array' then
      insert into public.training_program_feedback_questions (organization_id, program_id, question_key, position, label_el, label_en)
      select distinct on (k.key) p_organization_id, v_id, k.key, x.ord::integer, left(coalesce(x.value->>'labelEl', ''), 300), nullif(left(coalesce(x.value->>'labelEn', ''), 300), '')
        from jsonb_array_elements(p_program->'trainerFeedbackTemplate'->'questions') with ordinality x(value, ord)
       cross join lateral (select left(coalesce(nullif(x.value->>'id', ''), 'FQ-' || x.ord), 80) key) k
       where x.ord <= 20
       order by k.key, x.ord;
    end if;
  else
    v_before := jsonb_build_object('title', v_existing.title, 'category', v_existing.category, 'method', v_existing.method,
      'trainer', v_existing.trainer, 'audience', v_existing.audience, 'description', v_existing.description,
      'start_date', v_existing.start_date, 'due_date', v_existing.due_date, 'valid_months', v_existing.valid_months,
      'status', v_existing.status, 'start_time', v_existing.start_time, 'duration_hours', v_existing.duration_hours,
      'location', v_existing.location, 'organizer_department_id', v_existing.organizer_department_id);
    -- Πρόγραμμα του Προϊσταμένου: όπως στο 20261231670600. Από το FileMaker (v_imported): ένα πεδίο αλλάζει μόνο όταν
    -- το στέλνει η φόρμα· το είδος, η αξιολόγηση γνώσεων, το department_id και η σήμανση μένουν.
    update public.training_programs p set
      title = v_title,
      category = case when v_imported then coalesce(nullif(left(btrim(coalesce(p_program->>'category', '')), 60), ''), v_existing.category)
        else nullif(left(btrim(coalesce(p_program->>'category', '')), 60), '') end,
      method = case when v_imported then coalesce(nullif(left(btrim(coalesce(p_program->>'method', '')), 60), ''), v_existing.method)
        else nullif(left(btrim(coalesce(p_program->>'method', '')), 60), '') end,
      owner = case when v_imported and v_same_department then v_existing.owner else v_department_name end,
      trainer = case when v_imported and not (p_program ? 'trainer') then v_existing.trainer
        else nullif(left(btrim(coalesce(p_program->>'trainer', '')), 200), '') end,
      audience = case when v_imported and not (p_program ? 'audience') then v_existing.audience
        else coalesce(nullif(left(btrim(coalesce(p_program->>'audience', '')), 300), ''), case when v_imported then v_existing.audience end, v_department_name) end,
      description = case when v_imported and not (p_program ? 'description') then v_existing.description
        else nullif(left(btrim(coalesce(p_program->>'description', '')), 5000), '') end,
      start_date = case when v_imported and not (p_program ? 'startDate') then v_existing.start_date else v_start end,
      due_date = v_due,
      valid_months = case when v_imported and not (p_program ? 'validMonths') then v_existing.valid_months
        when btrim(coalesce(p_program->>'validMonths', '')) ~ '^[0-9]{1,3}$' and (p_program->>'validMonths')::integer between 1 and 600
        then (p_program->>'validMonths')::integer end,
      requires_assessment = case when v_imported then v_existing.requires_assessment else false end,
      pass_score = case when v_imported then v_existing.pass_score end,
      status = v_status,
      department_id = case when v_imported then v_existing.department_id else v_department end,
      delivery_kind = case when v_imported then v_existing.delivery_kind else 'intra_department' end,
      start_time = case when v_imported and not (p_program ? 'startTime') then v_existing.start_time
        when btrim(coalesce(p_program->>'startTime', '')) ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' then btrim(p_program->>'startTime')::time end,
      duration_hours = case when v_imported and not (p_program ? 'durationHours') then v_existing.duration_hours
        when btrim(coalesce(p_program->>'durationHours', '')) ~ '^[0-9]{1,4}([.,][0-9]+)?$' and replace(btrim(p_program->>'durationHours'), ',', '.')::numeric > 0
        then replace(btrim(p_program->>'durationHours'), ',', '.')::numeric end,
      location = case when v_imported and not (p_program ? 'location') then v_existing.location
        else nullif(left(btrim(coalesce(p_program->>'location', '')), 200), '') end,
      organizer_department_id = case when v_imported and v_same_department then v_existing.organizer_department_id else v_department end,
      created_by_department_manager = case when v_imported then v_existing.created_by_department_manager else true end,
      updated_by = auth.uid(), updated_at = now()
     where p.id = v_existing.id
    returning p.id, jsonb_build_object('title', p.title, 'category', p.category, 'method', p.method,
      'trainer', p.trainer, 'audience', p.audience, 'description', p.description,
      'start_date', p.start_date, 'due_date', p.due_date, 'valid_months', p.valid_months,
      'status', p.status, 'start_time', p.start_time, 'duration_hours', p.duration_hours,
      'location', p.location, 'organizer_department_id', p.organizer_department_id) into v_id, v_after;
    -- Οι αναθέσεις που δεν έχουν ξεκινήσει παίρνουν τη νέα προθεσμία (στο πρόγραμμα του FileMaker μόνο όταν αλλάζει).
    if not v_imported or v_due is distinct from v_existing.due_date then
      update public.training_assignments a set due_date = v_due, updated_by = auth.uid(), updated_at = now()
       where a.program_id = v_id and a.organization_id = p_organization_id and a.status = 'assigned' and a.due_date is distinct from v_due;
    end if;
    -- Τροποποίηση κλειδωμένου: η αιτιολογία και τα πεδία που άλλαξαν (πριν / μετά).
    if v_locked then
      select coalesce(jsonb_object_agg(b.key, jsonb_build_object('before', b.value, 'after', a.value)), '{}'::jsonb) into v_changes
        from jsonb_each(v_before) b join jsonb_each(v_after) a on a.key = b.key
       where a.value is distinct from b.value;
      perform private.training_department_record_amendment(p_organization_id, v_id, 'edit', v_reason, jsonb_build_object('fields', v_changes));
    end if;
  end if;
  return v_id;
end
$function$;

grant execute on function private.training_department_save_program(uuid, jsonb, text) to authenticated;

-- 3. Οι συμμετέχοντες: το τμήμα του προγράμματος (και του FileMaker) --------------------------------------------------
create or replace function private.training_department_set_participants(p_organization_id uuid, p_program_key text, p_employee_ids uuid[], p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_program public.training_programs%rowtype;
  v_department uuid;
  v_ids uuid[] := coalesce((select array_agg(distinct x) from unnest(coalesce(p_employee_ids, '{}'::uuid[])) x where x is not null), '{}'::uuid[]);
  v_today date := (now() at time zone 'Europe/Athens')::date;
  v_locked boolean;
  v_reason text;
  v_added integer := 0;
  v_restored integer := 0;
  v_cancelled text[] := '{}'::text[];
  v_kept text[] := '{}'::text[];
  v_amendment uuid;
begin
  v_membership := private.training_department_guard(p_organization_id);
  select * into v_program from public.training_programs p
   where p.organization_id = p_organization_id and p.program_key = p_program_key
   for update;
  if not found then raise exception 'TRAINING_PROGRAM_NOT_FOUND' using errcode = '22023'; end if;
  -- Το τμήμα του προγράμματος: του Προϊσταμένου ή, από το FileMaker, το τμήμα που γράφει (department_id).
  v_department := private.training_program_department(v_program);
  if v_department is null
     or not private.training_department_in_scope(v_membership, p_organization_id, v_department) then
    raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
  end if;
  -- Ολοκληρωμένο ή ακυρωμένο: κάθε αλλαγή συμμετεχόντων μόνο με αιτιολογία.
  v_locked := v_program.status in ('completed', 'cancelled');
  if v_locked then
    v_reason := private.training_amendment_reason(p_reason);
  end if;
  if cardinality(v_ids) > 500 then
    raise exception 'TRAINING_PARTICIPANTS_TOO_MANY' using errcode = '22023';
  end if;
  -- Κάθε νέος εργαζόμενος της λίστας (όποιος δεν συμμετέχει ήδη): του νοσοκομείου, του τμήματος του προγράμματος, ενεργός.
  if exists (select 1 from unnest(v_ids) x(id)
              where not exists (select 1 from public.training_assignments a
                                 where a.program_id = v_program.id and a.employee_id = x.id and a.status <> 'cancelled')
                and not exists (select 1 from public.employees e
                                 where e.id = x.id and e.organization_id = p_organization_id
                                   and e.department_id = v_department
                                   and coalesce(e.employment_status, 'active') = 'active')) then
    raise exception 'TRAINING_DEPARTMENT_EMPLOYEE_DENIED' using errcode = '42501';
  end if;

  -- Ξανά στη λίστα: η ακυρωμένη ανάθεση επανέρχεται (μία ανά εργαζόμενο).
  with restored as (
    update public.training_assignments a set status = 'assigned', due_date = v_program.due_date, assigned_date = v_today,
           updated_by = auth.uid(), updated_at = now()
     where a.organization_id = p_organization_id and a.program_id = v_program.id and a.status = 'cancelled'
       and a.employee_id = any (v_ids)
       and not exists (select 1 from public.training_assignments b
                        where b.program_id = a.program_id and b.employee_id = a.employee_id and b.status <> 'cancelled')
       and a.id = (select c.id from public.training_assignments c
                    where c.program_id = a.program_id and c.employee_id = a.employee_id and c.status = 'cancelled'
                    order by c.created_at desc limit 1)
    returning 1)
  select count(*) into v_restored from restored;

  -- Νέες αναθέσεις, με τις στήλες της training_save_assignment για συμμετέχοντα από το προσωπικό.
  with added as (
    insert into public.training_assignments (organization_id, assignment_key, program_id, employee_id, employee_code, employee_name, department_name,
      department_id, employee_user_id, email, account_linked, manual_entry, assigned_date, due_date, status)
    select p_organization_id, 'TRA-D-' || replace(gen_random_uuid()::text, '-', ''), v_program.id, e.id,
      nullif(btrim(coalesce(e.employee_code, '')), ''), nullif(btrim(concat_ws(' ', e.first_name, e.last_name)), ''),
      coalesce((select d.name from public.departments d where d.id = e.department_id), nullif(btrim(coalesce(e.department_name, '')), '')),
      e.department_id, e.user_id, nullif(btrim(coalesce(e.email, '')), ''), e.user_id is not null, false,
      v_today, v_program.due_date, 'assigned'
      from public.employees e
     where e.id = any (v_ids) and e.organization_id = p_organization_id
       and not exists (select 1 from public.training_assignments a
                        where a.organization_id = p_organization_id and a.program_id = v_program.id and a.employee_id = e.id)
    returning 1)
  select count(*) into v_added from added;

  -- Εκτός λίστας και έχει ήδη ξεκινήσει ή ολοκληρώσει: δεν αφαιρείται ποτέ (επιστρέφεται ως «kept»).
  select coalesce(array_agg(a.assignment_key order by a.assignment_key), '{}'::text[]) into v_kept
    from public.training_assignments a
   where a.organization_id = p_organization_id and a.program_id = v_program.id and a.status <> 'cancelled'
     and a.department_id = v_department
     and a.employee_id is not null and not (a.employee_id = any (v_ids))
     and not (a.status = 'assigned' and a.feedback_submitted_at is null and a.completion_confirmed_at is null
              and coalesce(a.attendance_response, '') <> 'confirmed');

  -- Εκτός λίστας: όποιος του τμήματος δεν έχει ξεκινήσει ακυρώνεται· τα ξεκινημένα και τα ολοκληρωμένα μένουν.
  with cancelled as (
    update public.training_assignments a set status = 'cancelled', updated_by = auth.uid(), updated_at = now()
     where a.organization_id = p_organization_id and a.program_id = v_program.id and a.status = 'assigned'
       and a.department_id = v_department
       and a.employee_id is not null and not (a.employee_id = any (v_ids))
       and a.feedback_submitted_at is null and a.completion_confirmed_at is null
       and coalesce(a.attendance_response, '') <> 'confirmed'
    returning a.assignment_key)
  select coalesce(array_agg(c.assignment_key), '{}'::text[]) into v_cancelled from cancelled c;

  if v_locked and (v_added + v_restored > 0 or cardinality(v_cancelled) > 0) then
    v_amendment := private.training_department_record_amendment(p_organization_id, v_program.id, 'participants', v_reason,
      jsonb_build_object('added', v_added + v_restored, 'cancelled', cardinality(v_cancelled), 'kept', cardinality(v_kept),
                         'cancelled_keys', to_jsonb(v_cancelled)));
  end if;

  return jsonb_build_object('added', v_added + v_restored, 'cancelled', cardinality(v_cancelled),
    'kept', cardinality(v_kept), 'kept_keys', to_jsonb(v_kept), 'amendment_id', v_amendment);
end
$function$;

grant execute on function private.training_department_set_participants(uuid, text, uuid[], text) to authenticated;

-- 4. Υλικό σε κλειδωμένο πρόγραμμα: πρώτα η αιτιολογία (και στο πρόγραμμα του FileMaker) -----------------------------
create or replace function private.training_department_amend_files(p_organization_id uuid, p_program_key text, p_reason text, p_files jsonb)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_program public.training_programs%rowtype;
begin
  v_membership := private.training_department_guard(p_organization_id);
  select * into v_program from public.training_programs p
   where p.organization_id = p_organization_id and p.program_key = p_program_key;
  if not found then raise exception 'TRAINING_PROGRAM_NOT_FOUND' using errcode = '22023'; end if;
  if private.training_program_department(v_program) is null
     or not private.training_department_in_scope(v_membership, p_organization_id, private.training_program_department(v_program)) then
    raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
  end if;
  return private.training_department_record_amendment(p_organization_id, v_program.id, 'files', p_reason,
    jsonb_build_object('files', case when jsonb_typeof(p_files) = 'array'
      then (select coalesce(jsonb_agg(left(x.value #>> '{}', 200)), '[]'::jsonb) from jsonb_array_elements(p_files) with ordinality x(value, ord) where x.ord <= 20)
      else '[]'::jsonb end));
end
$function$;

grant execute on function private.training_department_amend_files(uuid, text, text, jsonb) to authenticated;

-- 5. Ακύρωση προγράμματος τμήματος (σώμα του 20261231608000· ανοιχτό πρόγραμμα, και του FileMaker) -------------------
create or replace function private.training_department_cancel_program(p_organization_id uuid, p_program_key text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_program public.training_programs%rowtype;
begin
  v_membership := private.training_department_guard(p_organization_id);
  select * into v_program from public.training_programs p
   where p.organization_id = p_organization_id and p.program_key = p_program_key
   for update;
  if not found then raise exception 'TRAINING_PROGRAM_NOT_FOUND' using errcode = '22023'; end if;
  if private.training_program_department(v_program) is null
     or not private.training_department_in_scope(v_membership, p_organization_id, private.training_program_department(v_program)) then
    raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
  end if;
  if v_program.status in ('completed', 'cancelled') then
    raise exception 'TRAINING_PROGRAM_LOCKED' using errcode = '22023';
  end if;
  update public.training_programs p set status = 'cancelled', updated_by = auth.uid(), updated_at = now() where p.id = v_program.id;
  return v_program.id;
end
$function$;

grant execute on function private.training_department_cancel_program(uuid, text) to authenticated;

-- 6. Ποιος ανεβάζει υλικό (ο έλεγχος του attachments_training_program_insert_scope· το policy δεν αλλάζει) -------------
create or replace function private.training_department_manages_program(p_organization_id uuid, p_program_id text)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_program public.training_programs%rowtype;
begin
  if auth.uid() is null or p_organization_id is null or private.password_change_pending() then return false; end if;
  if coalesce(p_program_id, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  if 'training' = any (coalesce(private.org_disabled_modules(p_organization_id), '{}'::text[])) then return false; end if;
  select om.id into v_membership from public.organization_members om
   where om.user_id = auth.uid() and om.organization_id = p_organization_id and om.status = 'active'
     and private.training_department_head_role(om.role::text)
   limit 1;
  select * into v_program from public.training_programs p
   where p.id = p_program_id::uuid and p.organization_id = p_organization_id;
  if not found or private.training_program_department(v_program) is null
     or not private.training_department_in_scope(v_membership, p_organization_id, private.training_program_department(v_program)) then
    return false;
  end if;
  if v_program.status in ('completed', 'cancelled') then
    return exists (select 1 from public.training_program_amendments am
                    where am.program_id = v_program.id and am.organization_id = p_organization_id
                      and am.change_kind = 'files' and am.changed_by = auth.uid()
                      and am.changed_at > now() - interval '30 minutes');
  end if;
  return true;
end
$function$;

grant execute on function private.training_department_manages_program(uuid, text) to authenticated;

-- Δικαιώματα εκτέλεσης. Τα revoke τα τρέχει ο ιδιοκτήτης στο SQL Editor (docs/sql/training_imported_department_revoke.sql)·
-- εδώ μένουν για να είναι πλήρες το σχήμα. Η νέα βοηθητική συνάρτηση καλείται μόνο από τις συναρτήσεις του ιδιοκτήτη.
revoke all on function private.training_program_department(public.training_programs) from public, anon, authenticated;
