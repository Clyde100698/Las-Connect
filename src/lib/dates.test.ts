import { expect, it } from 'vitest'
import { dueLabel, formatDateTime, formatDay } from './dates'

it('shows Manila time', () => expect(formatDateTime('2026-12-19T07:05:00Z')).toBe('Dec 19, 2026, 3:05 PM'))
it('never shifts a plain date', () => expect(formatDay('2026-12-19')).toBe('Dec 19, 2026'))
it('counts days in Manila, not UTC', () => {
  const lateEvening = new Date('2026-12-19T17:00:00Z') // Dec 20, 1:00 AM in Manila
  expect(dueLabel('2026-12-19', lateEvening)).toEqual({ text: 'Overdue', overdue: true })
  expect(dueLabel('2026-12-20', lateEvening).text).toBe('Due today')
  expect(dueLabel('2026-12-21', lateEvening).text).toBe('Due in 1 day')
  expect(dueLabel('2026-12-25', lateEvening).text).toBe('Due in 5 days')
})
