-- Έγγραφα › Πρωτόκολλα (ιδιοκτήτης 29/11/2026): η επίσημη πηγή ενός πρωτοκόλλου, ο φορέας (π.χ. «RCOG Green-top 42») και ο
-- σύνδεσμος της οδηγίας στον ιστότοπό του. Κρατάμε σύνδεσμο, όχι αντίγραφο: οι οδηγίες των φορέων έχουν πνευματικά
-- δικαιώματα και ο σύνδεσμος δείχνει πάντα την τρέχουσα μορφή τους. Μόνο διεύθυνση http(s).
alter table public.controlled_documents add column if not exists source_issuer text;
alter table public.controlled_documents add column if not exists source_url text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'controlled_documents_source_check') then
    alter table public.controlled_documents add constraint controlled_documents_source_check check (
      (source_issuer is null or length(btrim(source_issuer)) between 1 and 200)
      and (source_url is null or (source_url ~* '^https?://[^[:space:]]+$' and length(source_url) <= 500)));
  end if;
end $$;
comment on column public.controlled_documents.source_issuer is 'Πρωτόκολλο: ο φορέας της οδηγίας (π.χ. RCOG Green-top 42, NICE NG235).';
comment on column public.controlled_documents.source_url is 'Πρωτόκολλο: ο σύνδεσμος της οδηγίας στον ιστότοπο του φορέα.';
