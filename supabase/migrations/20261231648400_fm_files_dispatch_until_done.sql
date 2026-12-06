-- Owner, 04/12/2026: «not all the suppliers' files are loaded». The FileMaker server hands the supplier documents
-- slowly (≈5 per call), so one call by hand at a time took days. The file fetch now goes on by itself every
-- 5 minutes while a file source is still pending or running, and stops when all are done.

create or replace function private.filemaker_import_dispatch(p_task text default 'pull')
returns bigint language plpgsql security definer set search_path to '' as $fn$
declare
  v_url text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'limoxis_functions_url');
  v_secret text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'limoxis_scheduler_secret');
begin
  if v_url is null or v_secret is null then return null; end if;
  if p_task = 'pull' and not (
    (select enabled from public.fm_stage_settings where id)
    and exists (select 1 from public.fm_stage_tables where status in ('pending', 'running'))) then
    return null;
  end if;
  -- The scheduled file fetch: only while a file source is still to be read.
  if p_task = 'files_scheduled' then
    if not exists (select 1 from public.fm_stage_file_sources where status in ('pending', 'running')) then return null; end if;
    p_task := 'files';
  end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/filemaker-import',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-limoxis-scheduler', v_secret),
    body := jsonb_build_object('task', p_task),
    timeout_milliseconds := 150000);
end;
$fn$;

-- Every 5 minutes (a call lasts at most 150 s, so two never overlap); after the files, their placing.
select cron.schedule('limoxis-filemaker-files', '*/5 * * * *', $$select private.filemaker_import_dispatch('files_scheduled');$$);
select cron.schedule('limoxis-filemaker-files-attach', '2-59/5 * * * *',
  $$select private.filemaker_import_dispatch('files_attach') where exists (select 1 from public.fm_stage_files where attach_entity_type is not null and attachment_id is null and attach_error is null and duplicate_of is null);$$);
