-- Το επίσημο PDF του φορέα στις νέες εκδόσεις «Προς έγκριση» των πρωτοκόλλων (ιδιοκτήτης 29/11/2026), όπου ο φορέας το
-- διαθέτει ελεύθερα (NICE, RCOG, ERC, DAS, ESC…). Το κατεβάζει το edge function protocol-pdf-fetch (με το μυστικό του
-- χρονοπρογραμματιστή), στο bucket «attachments» και στον πίνακα attachments. Όπου ο φορέας θέλει συνδρομή ή μπλοκάρει την
-- αυτόματη πρόσβαση μένει μόνο ο σύνδεσμος· το PDF το ανεβάζει η κλινική από την καρτέλα «Αρχεία».
-- Και αυτόματα: όταν εγκρίνεται αλλαγή πηγής «protocols» στο Κέντρο ενημερώσεων, μετά τις νέες εκδόσεις.

create or replace function private.protocol_pdf_dispatch(p_ids uuid[] default null)
returns bigint language plpgsql security definer set search_path to '' as $$
declare
  v_url text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'limoxis_functions_url');
  v_secret text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'limoxis_scheduler_secret');
begin
  if v_url is null or v_secret is null then return null; end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/protocol-pdf-fetch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-limoxis-scheduler', v_secret),
    body := jsonb_build_object('documentIds', coalesce(to_jsonb(p_ids), '[]'::jsonb)),
    timeout_milliseconds := 150000);
end;
$$;
revoke all on function private.protocol_pdf_dispatch(uuid[]) from public, anon, authenticated;

create or replace function private.protocol_source_change_approved()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_source record;
  r record;
  v_next integer;
  v_id uuid;
  v_ids uuid[] := '{}';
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
    v_ids := v_ids || v_id;
  end loop;
  -- Το νέο PDF του φορέα, όπου είναι ελεύθερο (protocol-pdf-fetch).
  if cardinality(v_ids) > 0 then perform private.protocol_pdf_dispatch(v_ids); end if;
  return new;
end;
$$;
revoke all on function private.protocol_source_change_approved() from public, anon, authenticated;
