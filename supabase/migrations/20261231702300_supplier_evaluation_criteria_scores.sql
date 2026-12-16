-- The old register keeps the scores of up to 9 criteria per evaluation in repeating fields; the first
-- import read only the first one. filemaker-import (task repetitions, form «property») has now staged
-- them all in fm_stage_records.data.repetitions. Here they go into quality_supplier_evaluation_scores
-- (owner, 16/12/2026), only where they give back the total of the old register:
--   every criterion scored                      → criteria_scores 'complete' (the form shows each score);
--   a criterion left blank (it counted as zero) → stays 'partial': each score shown, the total as recorded.
-- A score above the evaluation's scale of 5 that fits 10 (kitchen sheets filled in on 10) reads on 10.
-- The existing row (position 0, the first criterion) is updated; the others are added.
create temporary table fm_eval_criteria on commit drop as
with r as (
  select (data->>'Evaluation Contact ID')::bigint - 22220000 as sup, (data->>'Evaluation Date')::date as d, data->'repetitions' as rep
  from public.fm_stage_records where base_table = 'Supplier Evaluation' and data ? 'repetitions'),
c as (
  select r.sup, r.d, i as position, trim(rep->'Evaluation Criteria LK'->>i) as label,
         (rep->'Evaluation Criteria Weight LK'->>i)::numeric as weight, (rep->'Evaluation Weight Score'->>i)::numeric as score
  from r cross join generate_series(0, 8) i
  where nullif(trim(rep->'Evaluation Criteria LK'->>i), '') is not null),
e as (
  select e.id as evaluation_id, e.organization_id, e.created_by, e.total_score, e.score_scale,
         case when max(c.score) > e.score_scale and max(c.score) <= 10 then 10 else e.score_scale end as scale,
         count(*) as criteria, count(c.score) as scored, sum(c.weight * coalesce(c.score, 0)) as points
  from public.quality_supplier_evaluations e
  join public.quality_suppliers q on q.id = e.supplier_id
  join c on 'SUP-' || c.sup = q.code and c.d = e.evaluated_on
  where e.source = 'filemaker' and e.total_score is not null
  group by e.id)
select e.evaluation_id, e.organization_id, e.created_by, e.scale, e.criteria = e.scored as complete,
       c.position, c.label, c.weight, c.score
from e
join public.quality_supplier_evaluations x on x.id = e.evaluation_id
join public.quality_suppliers q on q.id = x.supplier_id
join c on 'SUP-' || c.sup = q.code and c.d = x.evaluated_on
where abs(e.points / e.scale * 100 - e.total_score) < 0.15
  and not exists (select 1 from c c2 where 'SUP-' || c2.sup = q.code and c2.d = x.evaluated_on and c2.score > e.scale);

update public.quality_supplier_evaluation_scores s
set criterion_label = f.label, weight = f.weight, score_scale = f.scale, score = f.score, updated_at = now()
from fm_eval_criteria f
where s.evaluation_id = f.evaluation_id and s.position = 0 and f.position = 0 and f.score is not null;

insert into public.quality_supplier_evaluation_scores (organization_id, evaluation_id, criterion_label, position, weight, score_scale, score, created_by)
select f.organization_id, f.evaluation_id, f.label, f.position, f.weight, f.scale, f.score, f.created_by
from fm_eval_criteria f
where f.score is not null
  and not exists (select 1 from public.quality_supplier_evaluation_scores s where s.evaluation_id = f.evaluation_id and s.position = f.position);

update public.quality_supplier_evaluations e
set criteria_scores = case when f.complete then 'complete' else 'partial' end,
    score_scale = f.scale,
    notes = case when f.complete
      then regexp_replace(regexp_replace(e.notes, ' και βαθμός μόνο του πρώτου κριτηρίου· τα υπόλοιπα κριτήρια δεν καταγράφηκαν ανά κριτήριο\.', ' (από το προηγούμενο μητρώο).'), '· οι βαθμοί ανά κριτήριο δεν καταγράφηκαν\.', '.')
      else regexp_replace(regexp_replace(e.notes, ' και βαθμός μόνο του πρώτου κριτηρίου· τα υπόλοιπα κριτήρια δεν καταγράφηκαν ανά κριτήριο\.', ' (από το προηγούμενο μητρώο)· όσα κριτήρια δεν είχαν βαθμό μέτρησαν ως μηδέν.'), '· οι βαθμοί ανά κριτήριο δεν καταγράφηκαν\.', '· όσα κριτήρια δεν είχαν βαθμό μέτρησαν ως μηδέν.') end,
    updated_at = now()
from (select distinct evaluation_id, scale, complete from fm_eval_criteria) f
where e.id = f.evaluation_id;
