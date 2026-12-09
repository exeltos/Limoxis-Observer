-- Τρία νέα σενάρια demo (Κουζίνα, Αιμοκάθαρση, Μητρώα): ο έλεγχος των κλειδιών
-- βημάτων δέχεται και τα νέα κλειδιά. Το εκτελεί ο ιδιοκτήτης στο SQL Editor.
alter table public.demo_evaluation_progress drop constraint if exists demo_evaluation_progress_step_key_check;
alter table public.demo_evaluation_progress add constraint demo_evaluation_progress_step_key_check check (step_key in (
  'guide_opened','patient_admission','clabsi_classification','microbiology_mdro','hand_hygiene','incident_capa','analysis_export',
  'employee_record','performance_evaluation','occupational_visit','occupational_exposure','quality_audit','antimicrobial_consumption',
  'committee_minutes','users_roles','custom_roles','department_overview','staff_training',
  'kitchen_recall','dialysis_blood_culture','register_indicators'
));
