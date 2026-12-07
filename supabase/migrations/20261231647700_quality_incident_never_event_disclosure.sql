-- Συμβάντα κατά το ΕΝ 15224 (ιδιοκτήτης 02/12/2026, «ναι σε όλα»):
-- 1. never_event: ο τύπος «απευκταίου συμβάντος» (never event) ενός σοβαρού ανεπιθύμητου συμβάντος, από τον κατάλογο
--    του σεμιναρίου ΕΝ 15224 (7 κατηγορίες, 1α–7δ: χειρουργικά, προϊόν/συσκευή, προστασία ασθενών, φροντίδα, περιβάλλον,
--    ακτινολογικά, πιθανά εγκληματικά). Ο κωδικός, π.χ. '4a' (ο κατάλογος είναι στο src/features/quality/qualityVocabulary.ts).
-- 2. patient_informed / patient_informed_on: «Ενημερώθηκε ο ασθενής ή η οικογένεια;» (ΕΝ 15224: ενημέρωση για κάθε
--    ανεπιθύμητο συμβάν) και πότε.
-- Μόνο προσθήκη στηλών· οι υπάρχουσες πολιτικές του πίνακα ισχύουν όπως είναι.

alter table public.quality_incidents add column if not exists never_event text;
alter table public.quality_incidents add column if not exists patient_informed text;
alter table public.quality_incidents add column if not exists patient_informed_on date;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'quality_incidents_never_event_check') then
    alter table public.quality_incidents add constraint quality_incidents_never_event_check
      check (never_event is null or never_event ~ '^[1-7][a-i]?$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quality_incidents_patient_informed_check') then
    alter table public.quality_incidents add constraint quality_incidents_patient_informed_check
      check (patient_informed is null or patient_informed in ('yes', 'no', 'notApplicable'));
  end if;
end
$$;

comment on column public.quality_incidents.never_event is 'The «never event» type of a serious adverse event (EN 15224 seminar list, 1a–7d).';
comment on column public.quality_incidents.patient_informed is 'Whether the patient or the family was informed of the event: yes, no, notApplicable.';
comment on column public.quality_incidents.patient_informed_on is 'When the patient or the family was informed.';
