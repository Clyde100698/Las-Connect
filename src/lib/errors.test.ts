import { describe, expect, it } from 'vitest'
import { friendlyError } from './errors'

describe('friendlyError', () => {
  it('says when the database needs an update', () => {
    expect(friendlyError({ code: 'PGRST202', message: 'Could not find the function' })).toMatch(/database needs an update/)
    expect(friendlyError({ code: 'PGRST205', message: 'Could not find the table' })).toMatch(/database needs an update/)
  })
  it('keeps messages written for people', () => {
    expect(friendlyError({ code: 'P0001', message: 'Enter the teacher\'s name.' })).toBe('Enter the teacher\'s name.')
  })
})
