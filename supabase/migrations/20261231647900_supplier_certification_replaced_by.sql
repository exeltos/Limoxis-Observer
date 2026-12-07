-- Owner, 04/12/2026: an old supplier certificate replaced by a newer one leaves the list.
-- replaced_by is the newer certificate (same supplier), set by hand («Αντικαταστάθηκε από…»)
-- or when a new document is added that replaces it. No foreign key: the two rows are saved
-- together and a deleted newer one simply brings the old one back.
alter table public.quality_supplier_certifications add column if not exists replaced_by uuid;
comment on column public.quality_supplier_certifications.replaced_by is 'The newer certificate of the same supplier that replaced this one; it then leaves the list and the renewals.';
