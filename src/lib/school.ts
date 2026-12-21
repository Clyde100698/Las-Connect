import { formatDayShort } from './dates'
import type { Term } from './types'

/** K7MQ4XPA is shown as K7MQ-4XPA, which is easier to copy from a board. */
export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

export const joinLink = (code: string) => `${window.location.origin}/join?code=${code}`

/** Philippine school years open in June, so from June on the year is this one and the next. */
export function currentSchoolYear(now: Date = new Date()): string {
  const year = now.getFullYear()
  const start = now.getMonth() >= 5 ? year : year - 1
  return `${start}-${start + 1}`
}

export function nextSchoolYear(year: string): string {
  const start = Number(year.slice(0, 4)) + 1
  return `${start}-${start + 1}`
}

/** The term to work in on a given day, and how to say it. Between terms that is the one that just ended. */
export function termOn(terms: Term[], day: string): { term: number; text: string } | null {
  const list = [...terms].sort((a, b) => a.term - b.term)
  if (list.length === 0) return null
  const now = list.filter((t) => t.starts_on <= day).at(-1)
  if (now && day <= now.ends_on) return { term: now.term, text: `Term ${now.term}` }
  const next = list.find((t) => t.starts_on > day)
  return { term: (now ?? list[0]).term, text: next ? `Term ${next.term} starts ${formatDayShort(next.starts_on)}` : 'classes have ended' }
}

/** "Sampaguita" of Grade 9 reads as "9 Sampaguita". */
export const sectionName = (s: { grade: number; name: string }) => `${s.grade} ${s.name}`
