-- PEWS and MEWS as clinical scales of the patient record (owner, 06/12/2026), scored by
-- src/features/clinical-scales/clinicalScaleEngine.ts with the limits of the hospital's pocket cards
-- (Nursing Directorate, version 1, after the NHS PEWS and MEWS). PEWS: breaths, systolic BP and pulse by age
-- group (15–17 years use the 12–14 limits). MEWS: an empty urine output was not measured and counts 0; 30 ml/h
-- is normal. The response under the score is the card's. The earlier governed PEWS placeholder retires.
insert into public.clinical_scale_definitions
(scale_key, version, name_el, name_en, category, population, min_age_years, max_age_years, settings, definition, source_authority, source_reference, status)
values
(
  'pews', 'PEWS-CARD-1',
  'PEWS — Σκορ άμεσης ανταπόκρισης παιδιών', 'PEWS — Paediatric Early Warning Score',
  'deterioration', array['pediatric'], 0, 17.999, array['pediatric_ward', 'pediatric_ed', 'picu', 'ward', 'ed'],
  jsonb_build_object('engine', 'deterministic', 'scoringStatus', 'ready', 'engineVersion', '1.0', 'inputPolicy', 'explicit_values_only', 'scoreRange', jsonb_build_array(0, 19), 'sourceChecked', '2026-12-06'),
  'Νοσηλευτική Διεύθυνση (κάρτα τσέπης, έκδοση 1)',
  'Κάρτα τσέπης PEWS παίδων, βασισμένη στο NHS PEWS',
  'approved'
),
(
  'mews', 'MEWS-CARD-1',
  'MEWS — Σκορ άμεσης ανταπόκρισης εγκύων', 'MEWS — Maternal Early Warning Score',
  'deterioration', array['adult', 'pediatric'], 12, null, array['maternity', 'postnatal'],
  jsonb_build_object('engine', 'deterministic', 'scoringStatus', 'ready', 'engineVersion', '1.0', 'inputPolicy', 'explicit_values_only', 'scoreRange', jsonb_build_array(0, 26), 'sourceChecked', '2026-12-06'),
  'Νοσηλευτική Διεύθυνση (κάρτα τσέπης, έκδοση 1)',
  'Κάρτα τσέπης MEWS εγκύων, βασισμένη στο NHS MEWS',
  'approved'
)
on conflict (scale_key, version) do nothing;

update public.clinical_scale_definitions set status = 'retired' where scale_key = 'pews' and version = 'PEWS-GOVERNED' and status = 'draft';
