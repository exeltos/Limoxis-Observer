import { supabase as configuredSupabase, type Cloud } from '../../core/supabase/client'
import { hasSupabaseConfig } from '../../core/config/env'
import { isDemoDataEnvironment } from '../../core/data/dataEnvironment'
import type { Json } from '../../core/supabase/database.types'

// The quiz of a pocket card (owner, 06/12/2026). The questions and their scoring live in the database
// (20261231648500_pocket_card_quizzes.sql): the browser gets the questions and options in random order, never which
// option is correct, and the database scores the answers and writes the attempt as a completed training assignment
// (with a 12-month certificate on a pass). The browser-only sample hospital has no database: there the same catalogue
// is scored in memory (pocketQuizDemo.ts), loaded only in the demo.
const supabase = configuredSupabase as Cloud

export interface PocketQuizOption { id: string, text: string, textEn: string }
export interface PocketQuizQuestion { key: string, text: string, textEn: string, options: PocketQuizOption[] }
export interface PocketQuizAttempt { key: string, date: string | null, submittedAt: string | null, score: number | null, passed: boolean | null }
export interface PocketQuizCertificate { key: string, issuedDate: string | null, validUntil: string | null }
// `practice`: the platform owner's test (not an employee of the hospital): scored, nothing recorded, no certificate.
export interface PocketQuizHistory { attempts: PocketQuizAttempt[], certificate: PocketQuizCertificate | null, practice?: boolean }
export interface PocketQuizStart extends PocketQuizHistory { programKey: string | null, passScore: number, questions: PocketQuizQuestion[] }
export interface PocketQuizResult extends PocketQuizHistory { score: number, passed: boolean, correct: number, total: number, results: Record<string, boolean> }

export const pocketQuizAvailable = () => isDemoDataEnvironment() || (hasSupabaseConfig && Boolean(supabase))

export async function startPocketQuiz(organizationId: string, cardKey: string): Promise<PocketQuizStart> {
  if (isDemoDataEnvironment()) return (await import('./pocketQuizDemo')).startDemoPocketQuiz(cardKey)
  const { data, error } = await supabase.rpc('pocket_card_quiz_start', { p_organization_id: organizationId, p_card_key: cardKey })
  if (error) throw error
  return data as unknown as PocketQuizStart
}

export async function submitPocketQuiz(organizationId: string, cardKey: string, answers: Record<string, string>): Promise<PocketQuizResult> {
  if (isDemoDataEnvironment()) return (await import('./pocketQuizDemo')).submitDemoPocketQuiz(cardKey, answers)
  const { data, error } = await supabase.rpc('pocket_card_quiz_submit', { p_organization_id: organizationId, p_card_key: cardKey, p_answers: answers as Json })
  if (error) throw error
  return data as unknown as PocketQuizResult
}

// The database's refusal in words.
export function pocketQuizError(error: unknown, en: boolean) {
  const text = String((error as { message?: string })?.message || error || '')
  if (/PERMISSION_DENIED/.test(text)) return en ? 'You cannot take this test in this hospital.' : 'Δεν μπορείτε να κάνετε αυτό το τεστ σε αυτό το νοσοκομείο.'
  if (/POCKET_QUIZ_NOT_AVAILABLE/.test(text)) return en ? 'The training manager has cancelled this card’s programme.' : 'Ο υπεύθυνος εκπαίδευσης έχει ακυρώσει το πρόγραμμα αυτής της κάρτας.'
  if (/POCKET_QUIZ_INCOMPLETE/.test(text)) return en ? 'Answer every question.' : 'Απαντήστε σε όλες τις ερωτήσεις.'
  return en ? 'The test could not be loaded. Try again.' : 'Δεν ήταν δυνατή η φόρτωση του τεστ. Δοκιμάστε ξανά.'
}
