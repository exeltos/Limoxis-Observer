-- Εκπαιδευτικό υλικό ως σύνδεσμος (ιδιοκτήτης 11/12/2026): «Προσθήκη συνδέσμου».
-- Ως τώρα το training_program_materials γραφόταν μόνο από το training_save_program του Γραφείου Εκπαίδευσης (όλη η λίστα
-- μαζί) και από το FileMaker· κανείς δεν μπορούσε να προσθέσει έναν σύνδεσμο (OneDrive, YouTube) σε ένα πρόγραμμα, και ο
-- Προϊστάμενος τμήματος δεν έχει καμία πολιτική εγγραφής στον πίνακα (μόνο training_program_materials_read). Τα μεγάλα
-- βίντεο δεν ανεβαίνουν (όριο 50 MB): προστίθενται ως σύνδεσμος. Τώρα:
--   1. private.training_material_link_program: ο κοινός έλεγχος του καλούντα. Συνδεδεμένος χρήστης, χωρίς εκκρεμή αλλαγή
--      κωδικού, ενότητα Εκπαίδευση ανοιχτή. Γραφείο Εκπαίδευσης (current_user_has_capability 'manage_training'): κάθε
--      πρόγραμμα. Αλλιώς Προϊστάμενος (private.training_department_guard) για πρόγραμμα του τμήματός του
--      (private.training_program_department, και τα προγράμματα του FileMaker). Ολοκληρωμένο ή ακυρωμένο πρόγραμμα: ο
--      Προϊστάμενος δίνει αιτιολογία (training_amendment_reason + training_department_record_amendment, είδος 'files')
--      ή έχει δώσει δική του «Υλικό με αιτιολογία» τα τελευταία 30 λεπτά (όπως το ανέβασμα αρχείων).
--   2. public/private.training_program_set_material_link(p_organization_id, p_program_key, p_material_key, p_title,
--      p_url, p_reason): νέο υλικό-σύνδεσμος (material_key 'MAT-LINK-…', material_type 'link', στο τέλος της λίστας) ή,
--      με p_material_key, ο σύνδεσμος ενός υπάρχοντος υλικού (π.χ. του FileMaker που το αρχείο του δεν μεταφέρθηκε: ο
--      τίτλος του FileMaker μένει). Σύνδεσμος υποχρεωτικός, μόνο http:// ή https://, χωρίς κενά, έως 1000 χαρακτήρες·
--      τίτλος υποχρεωτικός για νέο υλικό, έως 300.
--   3. public/private.training_program_remove_material_link(p_organization_id, p_program_key, p_material_key, p_reason):
--      αφαιρεί έναν σύνδεσμο. Στο υλικό του FileMaker ('MAT-FM-…') αδειάζει μόνο το url (ο τίτλος και η γραμμή μένουν,
--      ξαναγίνεται «Το αρχείο δεν μεταφέρθηκε»)· άλλο υλικό-σύνδεσμος φεύγει από τη λίστα. Υλικό χωρίς σύνδεσμο δεν αγγίζεται.
--   Κάθε αλλαγή γράφεται στο system_audit_log (source 'training_material_link').
-- Η ανάγνωση δεν αλλάζει (training_program_materials_read: όποιος βλέπει το πρόγραμμα). Μόνο create or replace και grant·
-- κανένα drop, alter policy ή αλλαγή δεδομένων εδώ. Τα revoke είναι στο τέλος («-- Δικαιώματα εκτέλεσης») και στο
-- docs/sql/training_material_links_revoke.sql (τα τρέχει ο ιδιοκτήτης).

-- 1. Ποιος αλλάζει τους συνδέσμους ενός προγράμματος ------------------------------------------------------------------
create or replace function private.training_material_link_program(p_organization_id uuid, p_program_key text, p_reason text, p_change jsonb)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_membership uuid;
  v_program public.training_programs%rowtype;
  v_department uuid;
begin
  if auth.uid() is null or p_organization_id is null or private.password_change_pending() then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if 'training' = any (coalesce(private.org_disabled_modules(p_organization_id), '{}'::text[])) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  select * into v_program from public.training_programs p
   where p.organization_id = p_organization_id and p.program_key = p_program_key
   for update;
  if not found then raise exception 'TRAINING_PROGRAM_NOT_FOUND' using errcode = '22023'; end if;
  -- Το Γραφείο Εκπαίδευσης: κάθε πρόγραμμα (όπως το training_save_program).
  if public.current_user_has_capability(p_organization_id, 'manage_training') then
    return v_program.id;
  end if;
  -- Ο Προϊστάμενος: μόνο πρόγραμμα του τμήματός του.
  v_membership := private.training_department_guard(p_organization_id);
  v_department := private.training_program_department(v_program);
  if v_department is null or not private.training_department_in_scope(v_membership, p_organization_id, v_department) then
    raise exception 'TRAINING_DEPARTMENT_SCOPE_DENIED' using errcode = '42501';
  end if;
  if v_program.status in ('completed', 'cancelled') then
    if nullif(btrim(coalesce(p_reason, '')), '') is not null then
      perform private.training_department_record_amendment(p_organization_id, v_program.id, 'files', p_reason, coalesce(p_change, '{}'::jsonb));
    elsif not exists (select 1 from public.training_program_amendments am
                       where am.program_id = v_program.id and am.organization_id = p_organization_id
                         and am.change_kind = 'files' and am.changed_by = auth.uid()
                         and am.changed_at > now() - interval '30 minutes') then
      raise exception 'TRAINING_AMENDMENT_REASON_REQUIRED' using errcode = '22023';
    end if;
  end if;
  return v_program.id;
end
$function$;

-- 2. Προσθήκη συνδέσμου (νέο υλικό ή ο σύνδεσμος ενός υπάρχοντος) -------------------------------------------------------
create or replace function private.training_program_set_material_link(p_organization_id uuid, p_program_key text, p_material_key text, p_title text, p_url text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_url text := btrim(coalesce(p_url, ''));
  v_title text := left(btrim(coalesce(p_title, '')), 300);
  v_key text := nullif(btrim(coalesce(p_material_key, '')), '');
  v_program uuid;
  v_material public.training_program_materials%rowtype;
  v_shown text;
  v_position integer;
begin
  if auth.uid() is null then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if char_length(v_url) > 1000 or v_url !~* '^https?://[^\s/?#<>"]+[^\s<>"]*$' then
    raise exception 'TRAINING_MATERIAL_LINK_INVALID' using errcode = '22023';
  end if;
  if v_key is null and v_title = '' then
    raise exception 'TRAINING_MATERIAL_TITLE_REQUIRED' using errcode = '22023';
  end if;
  -- Ο σύνδεσμος ενός υπάρχοντος υλικού: το υλικό του FileMaker κρατά τον τίτλο του· μόνο ο σύνδεσμος συμπληρώνεται.
  if v_key is not null then
    select m.* into v_material from public.training_program_materials m
      join public.training_programs p on p.id = m.program_id and p.organization_id = m.organization_id
     where m.organization_id = p_organization_id and p.program_key = p_program_key and m.material_key = v_key;
    if not found then raise exception 'TRAINING_MATERIAL_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  v_shown := case when v_key is null then v_title when v_key like 'MAT-FM-%' or v_title = '' then v_material.title else v_title end;
  v_program := private.training_material_link_program(p_organization_id, p_program_key, p_reason,
    jsonb_build_object('files', jsonb_build_array(v_shown), 'link', jsonb_build_object('action', 'add', 'title', v_shown, 'url', v_url)));
  if v_key is not null then
    update public.training_program_materials m
       set url = v_url, title = v_shown, updated_by = auth.uid(), updated_at = now()
     where m.id = v_material.id and m.program_id = v_program
     returning * into v_material;
  else
    select coalesce(max(m.position), 0) + 1 into v_position from public.training_program_materials m where m.program_id = v_program;
    insert into public.training_program_materials (organization_id, program_id, material_key, position, title, material_type, url, created_by, updated_by)
    values (p_organization_id, v_program, 'MAT-LINK-' || left(replace(gen_random_uuid()::text, '-', ''), 16), v_position, v_title, 'link', v_url, auth.uid(), auth.uid())
    returning * into v_material;
  end if;
  insert into public.system_audit_log (organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'training_program', v_program::text,
          jsonb_build_object('source', 'training_material_link', 'action', case when v_key is null then 'add' else 'set' end,
                             'program_key', p_program_key, 'material_key', v_material.material_key, 'title', v_material.title, 'url', v_url));
  return jsonb_build_object('materialKey', v_material.material_key, 'title', v_material.title, 'type', coalesce(v_material.material_type, ''), 'url', v_material.url);
end
$function$;

create or replace function public.training_program_set_material_link(p_organization_id uuid, p_program_key text, p_material_key text, p_title text, p_url text, p_reason text)
returns jsonb
language sql
security invoker
set search_path to ''
as $function$
  select private.training_program_set_material_link(p_organization_id, p_program_key, p_material_key, p_title, p_url, p_reason)
$function$;

grant execute on function public.training_program_set_material_link(uuid, text, text, text, text, text) to authenticated;
grant execute on function private.training_program_set_material_link(uuid, text, text, text, text, text) to authenticated;

-- 3. Αφαίρεση συνδέσμου ------------------------------------------------------------------------------------------------
create or replace function private.training_program_remove_material_link(p_organization_id uuid, p_program_key text, p_material_key text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_program uuid;
  v_material public.training_program_materials%rowtype;
  v_imported boolean;
begin
  if auth.uid() is null then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if p_organization_id is null or nullif(btrim(coalesce(p_material_key, '')), '') is null then
    raise exception 'TRAINING_MATERIAL_NOT_FOUND' using errcode = '22023';
  end if;
  select m.* into v_material from public.training_program_materials m
    join public.training_programs p on p.id = m.program_id and p.organization_id = m.organization_id
   where m.organization_id = p_organization_id and p.program_key = p_program_key and m.material_key = btrim(p_material_key);
  -- Μόνο υλικό με σύνδεσμο: ένα υλικό χωρίς σύνδεσμο (π.χ. του FileMaker χωρίς αρχείο) δεν αγγίζεται.
  if not found or coalesce(v_material.url, '') !~* '^https?://' then
    raise exception 'TRAINING_MATERIAL_NOT_FOUND' using errcode = '22023';
  end if;
  v_program := private.training_material_link_program(p_organization_id, p_program_key, p_reason,
    jsonb_build_object('files', jsonb_build_array(v_material.title), 'link', jsonb_build_object('action', 'remove', 'title', v_material.title, 'url', v_material.url)));
  v_imported := v_material.material_key like 'MAT-FM-%';
  if v_imported then
    -- Το υλικό του FileMaker μένει (τίτλος, θέση)· φεύγει μόνο ο σύνδεσμος.
    update public.training_program_materials m set url = null, updated_by = auth.uid(), updated_at = now()
     where m.id = v_material.id and m.program_id = v_program;
  else
    delete from public.training_program_materials m where m.id = v_material.id and m.program_id = v_program and m.material_key not like 'MAT-FM-%';
  end if;
  insert into public.system_audit_log (organization_id, actor_user_id, event_type, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), 'update', 'training_program', v_program::text,
          jsonb_build_object('source', 'training_material_link', 'action', case when v_imported then 'clear' else 'remove' end,
                             'program_key', p_program_key, 'material_key', v_material.material_key, 'title', v_material.title, 'url', v_material.url));
  return jsonb_build_object('materialKey', v_material.material_key, 'kept', v_imported);
end
$function$;

create or replace function public.training_program_remove_material_link(p_organization_id uuid, p_program_key text, p_material_key text, p_reason text)
returns jsonb
language sql
security invoker
set search_path to ''
as $function$
  select private.training_program_remove_material_link(p_organization_id, p_program_key, p_material_key, p_reason)
$function$;

grant execute on function public.training_program_remove_material_link(uuid, text, text, text) to authenticated;
grant execute on function private.training_program_remove_material_link(uuid, text, text, text) to authenticated;

-- Δικαιώματα εκτέλεσης. Τα revoke τα τρέχει ο ιδιοκτήτης στο SQL Editor (docs/sql/training_material_links_revoke.sql)·
-- εδώ μένουν για να είναι πλήρες το σχήμα. Ο κοινός έλεγχος καλείται μόνο από τις δύο συναρτήσεις.
revoke all on function public.training_program_set_material_link(uuid, text, text, text, text, text) from public, anon;
revoke all on function private.training_program_set_material_link(uuid, text, text, text, text, text) from public, anon;
revoke all on function public.training_program_remove_material_link(uuid, text, text, text) from public, anon;
revoke all on function private.training_program_remove_material_link(uuid, text, text, text) from public, anon;
revoke all on function private.training_material_link_program(uuid, text, text, jsonb) from public, anon, authenticated;
