-- Hospital overview (owner, 15/12/2026): three incidence measures the European surveillance uses, each counted as
-- distinct patients in the period (a patient with three positive samples is one case):
--   - Clostridioides difficile: any positive, validated clinical result;
--   - MRSA bloodstream infection: Staphylococcus aureus in a blood culture, resistant to oxacillin / cefoxitin or
--     reported as MRSA by the laboratory;
--   - carbapenem-resistant Enterobacterales (CRE): an Enterobacterales isolate resistant to a carbapenem or reported
--     as CRE / CPE / KPC / NDM / VIM / OXA-48 by the laboratory.
-- The rates per 10,000 patient days are worked out in the app with the period's patient days. Hospital day: Athens.
create or replace function public.analysis_infection_incidence(p_organization_id uuid, p_from date, p_to date, p_department_id uuid default null::uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with positive as (
    select m.id, lower(coalesce(m.organism, '')) as organism, upper(coalesce(m.resistance_class, '')) as resistance,
      l.patient_id, l.sample_type
    from microbiology_results m
    join laboratory_samples l on l.id = m.sample_id and l.organization_id = m.organization_id
    where m.organization_id = p_organization_id
      and (select public.current_user_is_platform_owner() or public.current_user_has_org_role(p_organization_id, array['hospital_admin','infection_control_lead','infection_control_member','laboratory','doctor_reviewer','hospital_director']::public.app_role[]))
      and not (select private.org_modules_locked(p_organization_id, array['analysis']) or private.org_modules_locked(p_organization_id, array['laboratory','surveillance']))
      and m.result_status = 'positive'
      and m.validation_status in ('validated', 'amended')
      and not exists (select 1 from microbiology_results m2 where m2.organization_id = m.organization_id and m2.amended_from = m.id)
      and l.patient_id is not null
      and l.collected_at >= (p_from::timestamp at time zone 'Europe/Athens')
      and l.collected_at < ((p_to + 1)::timestamp at time zone 'Europe/Athens')
      and (p_department_id is null or l.department_id = p_department_id)
  ),
  resistant as (
    select a.microbiology_result_id as id,
      bool_or(a.sir_category = 'R' and (a.antimicrobial_code in ('ABX-OXA','ABX-FOX') or lower(coalesce(a.antimicrobial_name, '')) ~ '(oxacillin|cefoxitin)')) as mrsa,
      bool_or(a.sir_category = 'R' and (a.antimicrobial_code in ('ABX-MEM','ABX-IPM','ABX-ETP') or lower(coalesce(a.antimicrobial_name, '')) ~ '(meropenem|imipenem|ertapenem)')) as carbapenem
    from antimicrobial_susceptibility_results a
    where a.organization_id = p_organization_id and a.microbiology_result_id in (select id from positive)
    group by a.microbiology_result_id
  )
  select jsonb_build_object(
    'cdiff_patients', count(distinct p.patient_id) filter (where p.organism like '%difficile%'),
    'mrsa_bsi_patients', count(distinct p.patient_id) filter (where p.organism like '%staphylococcus aureus%' and p.sample_type = 'bloodCulture' and (p.resistance like '%MRSA%' or coalesce(r.mrsa, false))),
    'cre_patients', count(distinct p.patient_id) filter (where p.organism ~ '(escherichia|klebsiella|enterobacter|proteus|serratia|citrobacter|morganella|providencia)' and (p.resistance ~ '(CRE|CPE|KPC|NDM|VIM|OXA-48|CARBAPENEM)' or coalesce(r.carbapenem, false)))
  )
  from positive p
  left join resistant r on r.id = p.id
$function$;

grant execute on function public.analysis_infection_incidence(uuid, date, date, uuid) to authenticated;
