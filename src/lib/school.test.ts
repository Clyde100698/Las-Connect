import { expect, it } from 'vitest'
import { currentSchoolYear, nextSchoolYear, showCode, termOn } from './school'
import { DYES, weave } from './weave'

it('works out the school year from June', () => {
  expect(currentSchoolYear(new Date(2026, 11, 20))).toBe('2026-2027')
  expect(currentSchoolYear(new Date(2027, 2, 1))).toBe('2026-2027')
  expect(currentSchoolYear(new Date(2027, 5, 1))).toBe('2027-2028')
  expect(nextSchoolYear('2026-2027')).toBe('2027-2028')
})
it('knows the term, also between terms and outside the school year', () => {
  const t = (term: number, starts_on: string, ends_on: string) => ({ school_year: '2026-2027', term, starts_on, ends_on })
  const terms = [t(3, '2027-01-04', '2027-04-08'), t(1, '2026-06-08', '2026-09-15'), t(2, '2026-09-16', '2026-12-18')]
  expect(termOn(terms, '2026-06-01')).toEqual({ term: 1, text: 'Term 1 starts Jun 8' })
  expect(termOn(terms, '2026-06-08')).toEqual({ term: 1, text: 'Term 1' })
  expect(termOn(terms, '2026-09-16')).toEqual({ term: 2, text: 'Term 2' })
  expect(termOn(terms, '2026-12-18')).toEqual({ term: 2, text: 'Term 2' })
  expect(termOn(terms, '2026-12-20')).toEqual({ term: 2, text: 'Term 3 starts Jan 4' })
  expect(termOn(terms, '2027-04-09')).toEqual({ term: 3, text: 'classes have ended' })
  expect(termOn([], '2026-12-20')).toBeNull()
})
it('splits class codes', () => expect(showCode('K7MQ4XPA')).toBe('K7MQ-4XPA'))
it('gives each LAS its own steady cloth', () => {
  expect(weave('indigo', 'a')).toBe(weave('indigo', 'a'))
  expect(weave('indigo', 'a')).not.toBe(weave('indigo', 'b'))
  expect(weave('unknown', 'a')).toContain(encodeURIComponent(DYES.forest.base))
})
it('keeps white text readable on every dye', () => {
  const channel = (hex: string, i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  for (const { base } of Object.values(DYES)) {
    const l = 0.2126 * channel(base, 1) + 0.7152 * channel(base, 3) + 0.0722 * channel(base, 5)
    expect(1.05 / (l + 0.05)).toBeGreaterThan(5)
  }
})
