import type { LastProfile } from './types'

const KEY = 'las-connect-last-profile'

export function readLastProfile(): LastProfile | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LastProfile | null
    return p && typeof p.id === 'string' && ['learner', 'teacher', 'admin'].includes(p.role) ? p : null
  } catch {
    return null
  }
}

export function saveLastProfile({ id, first_name, full_name, role, section }: LastProfile): void {
  localStorage.setItem(KEY, JSON.stringify({ id, first_name, full_name, role, section: section && { name: section.name, grade: section.grade } }))
}

export function clearLastProfile(): void {
  localStorage.removeItem(KEY)
}
