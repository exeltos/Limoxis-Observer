-- Τα πρωτόκολλα στο Κέντρο ενημερώσεων πλατφόρμας (ιδιοκτήτης 29/11/2026, «ναι σε όλα, κάνε τα τέσσερα»).
-- 1. Κάθε επίσημος σύνδεσμος πρωτοκόλλου (controlled_documents.source_url) είναι πηγή του Κέντρου ενημερώσεων, στην ομάδα
--    «protocols». Ο κατάλογος ακολουθεί τα έγγραφα: ένας νέος σύνδεσμος προστίθεται μόνος του· τίποτα δεν σβήνεται.
-- 2. Ο έλεγχος συγκρίνει την ένδειξη έκδοσης της σελίδας (edge functions refresh-clinical-source / clinical-sources-watch,
--    _shared/clinicalSourceCheck.ts).
-- 3. Όταν ο Ιδιοκτήτης πλατφόρμας εγκρίνει μια αλλαγή πηγής «protocols», κάθε δημοσιευμένο πρωτόκολλο με αυτόν τον σύνδεσμο
--    (σε κάθε νοσοκομείο) παίρνει νέα έκδοση «Προς έγκριση», χωρίς το PDF της παλιάς· η δημοσιευμένη μένει ώσπου να εγκριθεί.
-- 4. Έλεγχος κάθε μήνα (pg_cron → clinical-sources-watch με το μυστικό του χρονοπρογραμματιστή από το Vault).

-- 1. Οι πηγές των πρωτοκόλλων.
create or replace function private.protocol_source_key(p_url text)
returns text language sql immutable set search_path to '' as $$
  select 'protocol-' || left(md5(lower(btrim(p_url))), 12)
$$;

create or replace function private.protocol_sources_sync()
returns integer language plpgsql security definer set search_path to '' as $$
declare v_count integer;
begin
  insert into public.clinical_content_sources (source_key, name, authority, source_url, content_area, status)
  select private.protocol_source_key(d.source_url),
         left(coalesce(nullif(btrim(d.source_issuer), ''), substring(d.source_url from '^https?://([^/]+)')), 200),
         coalesce(nullif(split_part(btrim(coalesce(d.source_issuer, '')), ' ', 1), ''), substring(d.source_url from '^https?://(?:www\.)?([^/]+)')),
         d.source_url, 'protocols', 'pending'
  from (select distinct on (lower(btrim(source_url))) source_url, source_issuer
          from public.controlled_documents
         where document_type = 'protocol' and source_url is not null and status not in ('archived', 'superseded')
         order by lower(btrim(source_url)), updated_at desc) d
  where not exists (select 1 from public.clinical_content_sources s where s.source_key = private.protocol_source_key(d.source_url))
  on conflict (source_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function private.protocol_sources_sync() from public, anon, authenticated;

create or replace function private.protocol_sources_sync_trigger()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform private.protocol_sources_sync();
  return null;
end;
$$;
revoke all on function private.protocol_sources_sync_trigger() from public, anon, authenticated;
create or replace trigger trg_controlled_documents_protocol_sources after insert or update of source_url on public.controlled_documents
  for each statement execute function private.protocol_sources_sync_trigger();

-- 3. Εγκεκριμένη αλλαγή πηγής «protocols» → νέα έκδοση «Προς έγκριση» των πρωτοκόλλων της.
create or replace function private.protocol_source_change_approved()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_source record;
  r record;
  v_next integer;
  v_id uuid;
begin
  if new.review_status is distinct from 'approved' or old.review_status = 'approved' then return new; end if;
  select * into v_source from public.clinical_content_sources s where s.id = new.source_id and s.content_area = 'protocols';
  if not found then return new; end if;
  for r in
    select d.* from public.controlled_documents d
     where d.document_type = 'protocol' and d.status = 'published' and lower(btrim(d.source_url)) = lower(btrim(v_source.source_url))
       and not exists (select 1 from public.controlled_documents x where x.revision_of_id = d.id and x.status in ('draft', 'review', 'approved'))
     order by d.organization_id, d.code
  loop
    select coalesce(max(substring(c.code from '^DOC-([0-9]+)$')::integer), 0) + 1 into v_next from public.controlled_documents c where c.organization_id = r.organization_id;
    insert into public.controlled_documents (organization_id, code, title, document_type, protocol_kind, clinical_area, source_issuer, source_url, department_id, audience, status, version,
      description, owner_id, revision_of_id, supersedes_id, revision_reason)
    values (r.organization_id, 'DOC-' || lpad(v_next::text, 3, '0'), r.title, r.document_type, r.protocol_kind, r.clinical_area, r.source_issuer, r.source_url, r.department_id, r.audience,
      'review', split_part(coalesce(r.version, '1.0'), '.', 1) || '.' || (coalesce(nullif(split_part(r.version, '.', 2), ''), '0')::integer + 1)::text,
      r.description, r.owner_id, r.id, r.id,
      left('Ο φορέας έχει νέα έκδοση (Κέντρο ενημερώσεων πλατφόρμας, ' || to_char(new.checked_at at time zone 'Europe/Athens', 'DD/MM/YYYY') || ')'
        || coalesce(': ' || nullif(v_source.current_version, ''), '') || '. Ελέγξτε τον επίσημο σύνδεσμο και ενημερώστε το πρωτόκολλο πριν την έγκριση.', 1000))
    returning id into v_id;
    -- Η νέα έκδοση δεν κρατά το PDF της παλιάς: δεν είναι πια το ισχύον.
    update public.attachments a set deleted_at = now()
     where a.entity_type = 'controlled_document' and a.entity_id = v_id::text and a.deleted_at is null and a.metadata ? 'inherited_from_document_id';
  end loop;
  return new;
end;
$$;
revoke all on function private.protocol_source_change_approved() from public, anon, authenticated;
create or replace trigger trg_clinical_source_history_protocols after update of review_status on public.clinical_content_source_history
  for each row execute function private.protocol_source_change_approved();

-- 4. Κάθε μήνα.
create or replace function private.clinical_sources_dispatch()
returns bigint language plpgsql security definer set search_path to '' as $$
declare
  v_url text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'limoxis_functions_url');
  v_secret text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'limoxis_scheduler_secret');
begin
  if v_url is null or v_secret is null then return null; end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/clinical-sources-watch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-limoxis-scheduler', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 300000);
end;
$$;
revoke all on function private.clinical_sources_dispatch() from public, anon, authenticated;

-- Την 1η κάθε μήνα, 07:23 ώρα Ελλάδας (χειμώνας). cron.schedule με το ίδιο όνομα ενημερώνει την υπάρχουσα εργασία.
select cron.schedule('limoxis-clinical-sources-watch', '23 5 1 * *', 'select private.clinical_sources_dispatch()');

select private.protocol_sources_sync();
