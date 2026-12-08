-- Τύπος οργανισμού «Κέντρο αιμοκάθαρσης» (ιδιοκτήτης, 08/12/2026). Η νέα τιμή μπαίνει μόνη της: μια τιμή enum
-- χρησιμοποιείται μόνο μετά το τέλος της συναλλαγής που την πρόσθεσε.
alter type public.organization_type add value if not exists 'dialysis_centre';
