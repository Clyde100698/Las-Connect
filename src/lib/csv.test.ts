import { describe, expect, it } from 'vitest'
import { csvCell, toCsv } from './csv'

describe('csv', () => {
  it('escapes quotes, commas and line breaks', () => expect(csvCell('say "hi", ok\nbye')).toBe('"say ""hi"", ok\nbye"'))
  it.each(['=1+1', '+1', '-1', '@SUM(A1)'])('neutralises the formula %s', (s) => expect(csvCell(s)).toBe(`"'${s}"`))
  it('leaves safe and empty values alone', () => {
    expect(csvCell(95.5)).toBe('"95.5"')
    expect(csvCell('a=b')).toBe('"a=b"')
    expect(csvCell(null)).toBe('""')
  })
  it('joins rows with CRLF', () => expect(toCsv(['a', 'b'], [[1, '=x']])).toBe('"a","b"\r\n"1","\'=x"'))
})
