-- «Προμηθευτές» και «Αυτοαξιολόγηση» τμήματος μόνο για τον προϊστάμενο (ιδιοκτήτης, 11/12/2026): Προϊστάμενος Τμήματος
-- και Υπεύθυνος Εργαστηρίου. Το προσωπικό του τμήματος (Χρήστης Τμήματος, Νοσηλευτής Σύνδεσμος, Εργαστήριο) δεν τα
-- διαβάζει ούτε απαντά.
-- Εδώ: η συνάρτηση με τα τμήματα όπου ο χρήστης είναι προϊστάμενος και η αποθήκευση απαντήσεων μόνο από αυτούς.
-- Οι πολιτικές ανάγνωσης (drop/create) και το revoke της νέας συνάρτησης είναι στο
-- docs/sql/department_heads_suppliers_self_assessment.sql και τα τρέχει ο ιδιοκτήτης.

create or replace function private.current_user_head_department_scopes()
returns text[]
language sql
stable security definer
set search_path to ''
as $function$
  select coalesce(array_agg(om.organization_id::text || ':' || oms.department_id::text), '{}')
  from public.organization_members om join public.organization_member_scopes oms on oms.membership_id = om.id
  where om.user_id = auth.uid() and om.status = 'active' and om.role in ('department_manager', 'laboratory_head');
$function$;

grant execute on function private.current_user_head_department_scopes() to authenticated;

create or replace function public.quality_self_assessment_save(p_id uuid, p_answers jsonb, p_submit boolean default false)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_row public.quality_self_assessments;
  v_manager boolean;
  v_department boolean;
  v_checklist jsonb;
  v_total integer;
  v_answered integer;
  v_score integer;
begin
  if auth.uid() is null or p_id is null then
    raise exception 'PERMISSION_DENIED';
  end if;
  v_row := (select r from public.quality_self_assessments r where r.id = p_id);
  if v_row.id is null then
    raise exception 'SELF_ASSESSMENT_NOT_FOUND';
  end if;
  v_manager := v_row.organization_id = any (private.current_user_quality_manage_orgs());
  -- Μόνο ο προϊστάμενος του τμήματος απαντά (ιδιοκτήτης, 11/12/2026).
  v_department := v_row.status = 'released' and (v_row.organization_id::text || ':' || v_row.department_id::text) = any (private.current_user_head_department_scopes());
  if not (v_manager or v_department) then
    raise exception 'PERMISSION_DENIED';
  end if;
  if v_row.status in ('submitted', 'closed') and not v_manager then
    raise exception 'SELF_ASSESSMENT_LOCKED';
  end if;
  if v_row.status = 'closed' then
    raise exception 'SELF_ASSESSMENT_LOCKED';
  end if;

  v_checklist := coalesce((
    select jsonb_agg(
      case when a.e is null then c.e
           else c.e || jsonb_build_object(
             'answer', case when a.e->>'answer' in ('yes', 'partial', 'no', 'na') then a.e->>'answer' else '' end,
             'note', left(coalesce(a.e->>'note', ''), 2000),
             'evidence', left(coalesce(a.e->>'evidence', ''), 2000)) end
      order by c.ord)
    from jsonb_array_elements(v_row.checklist) with ordinality as c(e, ord)
    left join lateral (select x.e from jsonb_array_elements(case when jsonb_typeof(p_answers) = 'array' then p_answers else '[]'::jsonb end) x(e) where x.e->>'id' = c.e->>'id' limit 1) a on true
  ), '[]'::jsonb);
  select f.total, f.answered, f.score into v_total, v_answered, v_score from private.quality_self_assessment_figures(v_checklist) f;
  if coalesce(p_submit, false) and (v_total = 0 or v_answered < v_total) then
    raise exception 'SELF_ASSESSMENT_INCOMPLETE';
  end if;
  update public.quality_self_assessments r
     set checklist = v_checklist, total_count = v_total, answered_count = v_answered, score = v_score,
         status = case when coalesce(p_submit, false) then 'submitted' else r.status end,
         submitted_at = case when coalesce(p_submit, false) then now() else r.submitted_at end,
         submitted_by = case when coalesce(p_submit, false) then auth.uid() else r.submitted_by end,
         updated_at = now(), updated_by = auth.uid()
   where r.id = p_id;
  return jsonb_build_object('total', v_total, 'answered', v_answered, 'score', v_score, 'submitted', coalesce(p_submit, false));
end;
$function$;
