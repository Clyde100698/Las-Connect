const ZONE = 'Asia/Manila'

const dateTime = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
})
const dateOnly = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, month: 'short', day: 'numeric', year: 'numeric' })
const plainDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })
const clock = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' })
const dayMonth = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

// Some browsers put a narrow no-break space before AM/PM; normalise it so text and CSV stay plain.
const plain = (s: string) => s.replace(/\u202f/g, ' ')

export const formatDateTime = (iso: string) => plain(dateTime.format(new Date(iso)))
export const formatDate = (iso: string) => plain(dateOnly.format(new Date(iso)))
export const formatTime = (d: Date) => plain(clock.format(d))

/** A `date` column has no time zone, so format it as written. */
export const formatDay = (day: string) => plain(plainDate.format(new Date(`${day}T00:00:00Z`)))

export const formatDayShort = (day: string) => dayMonth.format(new Date(`${day}T00:00:00Z`))

/** Today in the Philippines, as 2026-12-20. */
export const today = (now: Date = new Date()) => isoDay.format(now)

export function daysUntil(day: string, now: Date = new Date()): number {
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today(now)}T00:00:00Z`)) / 86_400_000)
}

export function dueLabel(day: string, now: Date = new Date()): { text: string; overdue: boolean } {
  const n = daysUntil(day, now)
  if (n < 0) return { text: 'Overdue', overdue: true }
  if (n === 0) return { text: 'Due today', overdue: false }
  return { text: `Due in ${n} day${n === 1 ? '' : 's'}`, overdue: false }
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
