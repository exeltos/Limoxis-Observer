-- «Πρόταση θετικού» (laboratory_sample_proposals) carries the patient's full name, identifier and birth date.
-- The Division Director never completes a proposal and never sees one on screen; the read policy still let them read
-- their departments' proposals (owner, 16/12/2026: closed). The other roles keep their reads.
create policy laboratory_sample_proposals_no_division_director on public.laboratory_sample_proposals
  as restrictive for select to authenticated
  using (not private.current_user_is_division_director(organization_id));
