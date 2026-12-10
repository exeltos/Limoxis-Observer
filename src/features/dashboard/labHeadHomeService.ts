// The Laboratory head's home (owner 10/12/2026): «Δείγματα σήμερα» and «Θετικά εβδομάδας» for the whole laboratory,
// counted in the database (RLS: the laboratory roles read every sample of the hospital; a locked Laboratory module is
// cut there too). Days are the hospital's (Athens). null when a count fails: the tile shows «—», never the Demo's number.
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../core/supabase/client'
import { hasSupabaseConfig } from '../../core/config/env'
import { hospitalInstant, hospitalToday } from '../../core/dates/hospitalDate'
import { addDay } from '../calendar/calendarView'
import { labHeadWeekStart } from './labHeadHomeModel'

const startOf = (day: string) => new Date(hospitalInstant(day, '00:00') ?? `${day}T00:00:00Z`).toISOString()

async function count(query: PromiseLike<{ count: number | null, error: unknown }>): Promise<number | null> {
  const { count: total, error } = await query
  return error ? null : Number(total || 0)
}

export async function loadLabHeadFigures(organizationId: string | null | undefined): Promise<{ samplesToday: number | null, positivesWeek: number | null }> {
  if (!hasSupabaseConfig || !supabase || !organizationId) return { samplesToday: null, positivesWeek: null }
  const client = supabase as unknown as SupabaseClient
  const today = hospitalToday()
  const from = startOf(today), to = startOf(addDay(today, 1)), weekFrom = startOf(labHeadWeekStart(today))
  // As the Laboratory screen counts «Δείγματα σήμερα»: the request's day, else the collection's.
  const samplesToday = count(client.from('laboratory_samples').select('id', { count: 'exact', head: true }).eq('organization_id', organizationId)
    .or(`and(requested_at.gte.${from},requested_at.lt.${to}),and(requested_at.is.null,collected_at.gte.${from},collected_at.lt.${to})`))
  // Positive results that came out in the last 7 days (today included).
  const positivesWeek = count(client.from('microbiology_results').select('id', { count: 'exact', head: true }).eq('organization_id', organizationId)
    .eq('result_status', 'positive').gte('resulted_at', weekFrom).lt('resulted_at', to))
  const [samples, positives] = await Promise.all([samplesToday.catch(() => null), positivesWeek.catch(() => null)])
  return { samplesToday: samples, positivesWeek: positives }
}
