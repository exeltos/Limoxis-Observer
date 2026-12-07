-- Έγγραφα: οι αναγνώσεις του τμήματος για τον Προϊστάμενο (ιδιοκτήτης 02/12/2026, «ναι σε όλα»). Ποιοι του τμήματος
-- (ή της Διεύθυνσης, για τον Διευθυντή Διεύθυνσης) έχουν διαβάσει κάθε έγγραφο που τους στάλθηκε για ανάγνωση, και
-- ποιοι όχι. Μόνο τα μέλη του δικού του τμήματος· τίποτα για άλλα τμήματα.
-- Επιστρέφει { announcements: [διανομές εγγράφων], members: [μέλη του τμήματος], acks: [αναγνώσεις τους] }.

create or replace function public.department_document_reads(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_departments uuid[];
begin
  if auth.uid() is null or private.password_change_pending() then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  -- Τα τμήματα του Προϊσταμένου, ή της Διεύθυνσης του Διευθυντή.
  select array_agg(distinct s.department_id) into v_departments
    from public.organization_members m join public.organization_member_scopes s on s.membership_id = m.id
   where m.user_id = auth.uid() and m.organization_id = p_organization_id and m.status = 'active'
     and m.role = 'department_manager' and s.department_id is not null;
  if v_departments is null then
    select array_agg(split_part(k, ':', 2)::uuid) into v_departments
      from unnest(private.current_user_division_scope_keys()) k
     where split_part(k, ':', 1) = p_organization_id::text;
  end if;
  if v_departments is null or array_length(v_departments, 1) is null then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'announcements', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'audienceType', a.audience_type,
        'audienceValues', a.audience_values, 'linkPath', a.link_path, 'createdAt', a.created_at) order by a.created_at desc)
      from public.management_announcements a
     where a.organization_id = p_organization_id and a.requires_ack and a.link_path like '/documents/%'), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(distinct jsonb_build_object('userId', m.user_id, 'name', coalesce(nullif(p.full_name, ''), p.username, ''),
        'role', m.role::text, 'departmentIds', (select coalesce(jsonb_agg(s2.department_id), '[]'::jsonb) from public.organization_member_scopes s2 where s2.membership_id = m.id)))
      from public.organization_members m
      join public.organization_member_scopes s on s.membership_id = m.id and s.department_id = any (v_departments)
      left join public.profiles p on p.id = m.user_id
     where m.organization_id = p_organization_id and m.status = 'active'), '[]'::jsonb),
    'acks', coalesce((select jsonb_agg(jsonb_build_object('announcementId', k.announcement_id, 'userId', k.user_id, 'acknowledgedAt', k.acknowledged_at))
      from public.management_announcement_acknowledgements k
      join public.management_announcements a on a.id = k.announcement_id and a.requires_ack and a.link_path like '/documents/%'
     where k.organization_id = p_organization_id
       and exists (select 1 from public.organization_members m join public.organization_member_scopes s on s.membership_id = m.id
                    where m.user_id = k.user_id and m.organization_id = p_organization_id and s.department_id = any (v_departments))), '[]'::jsonb)
  );
end;
$function$;
revoke all on function public.department_document_reads(uuid) from public, anon;
grant execute on function public.department_document_reads(uuid) to authenticated;
