-- Τρέχει ο ιδιοκτήτης στο SQL Editor (ο agent δεν εκτελεί drop/revoke).
-- «Προμηθευτές» και «Αυτοαξιολόγηση» τμήματος: ανάγνωση μόνο από τον προϊστάμενο (Προϊστάμενος Τμήματος,
-- Υπεύθυνος Εργαστηρίου). Η Ποιότητα και ο ιδιοκτήτης πλατφόρμας κρατούν την πρόσβασή τους από τις άλλες πολιτικές.
-- Οι αξιολογήσεις και τα πιστοποιητικά προμηθευτή ακολουθούν αυτόματα (διαβάζονται όταν διαβάζεται ο προμηθευτής).
begin;

revoke all on function private.current_user_head_department_scopes() from public, anon;

drop policy if exists quality_suppliers_department_read on public.quality_suppliers;
create policy quality_suppliers_department_read on public.quality_suppliers for select to authenticated using (
  exists (select 1 from unnest(quality_suppliers.department_ids) d(id)
          where (quality_suppliers.organization_id::text || ':' || d.id::text) = any ((select private.current_user_head_department_scopes())::text[]))
);

drop policy if exists quality_self_assessments_read on public.quality_self_assessments;
create policy quality_self_assessments_read on public.quality_self_assessments for select to authenticated using (
  (select public.current_user_is_platform_owner())
  or organization_id = any ((select private.current_user_quality_read_orgs())::uuid[])
  or (status = any (array['released', 'submitted', 'closed'])
      and (organization_id::text || ':' || department_id::text) = any ((select private.current_user_head_department_scopes())::text[]))
);

commit;
