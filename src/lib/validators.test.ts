import { describe, expect, it } from 'vitest'
import { isAllowedVideoUrl, validateLas, validatePdf, validateWork, videoHost } from './validators'

describe('isAllowedVideoUrl', () => {
  it.each([
    'https://youtube.com/watch?v=abc',
    'https://www.youtube.com/watch?v=abc',
    'https://m.youtube.com/watch?v=abc',
    'https://youtu.be/abc',
    'https://drive.google.com/file/d/abc/view?usp=sharing',
    'https://docs.google.com/file/d/abc',
    'https://www.facebook.com/watch/?v=1',
    'https://fb.watch/abc/',
    'https://vt.tiktok.com/abc/',
    'https://vimeo.com/1',
    'https://www.dropbox.com/s/abc',
    'https://onedrive.live.com/?id=1',
    'https://1drv.ms/v/abc',
    'HTTPS://YouTube.com/watch?v=abc',
  ])('accepts %s', (url) => expect(isAllowedVideoUrl(url)).toBe(true))

  it.each([
    'http://youtube.com/watch?v=abc',
    'youtube.com/watch?v=abc',
    'https://youtube.com.evil.com',
    'https://youtube.com.evil.com/watch',
    'https://evil.com/?u=youtube.com',
    'https://evil.com/https://youtube.com/',
    'https://notyoutube.com/watch',
    'https://youtube.com@evil.com/',
    'https://evil.com@youtube.com/',
    'https://youtube.com\\.evil.com/',
    'https://youtube.com/watch?v=a b',
    'https://youtube.com/\nwatch',
    'https://drive.example.com/',
    'javascript:alert(1)//https://youtube.com/',
    '',
    null,
    undefined,
  ])('rejects %s', (url) => expect(isAllowedVideoUrl(url)).toBe(false))

  it('limits length to 500', () => {
    const base = 'https://youtube.com/'
    expect(isAllowedVideoUrl(base + 'a'.repeat(500 - base.length))).toBe(true)
    expect(isAllowedVideoUrl(base + 'a'.repeat(501 - base.length))).toBe(false)
  })

  it('shows a short host name', () => expect(videoHost('https://www.youtube.com/x')).toBe('youtube.com'))
})

describe('validateWork', () => {
  it('needs an answer or a link', () => expect(validateWork('  ', ' ').form).toBeTruthy())
  it('accepts either one, ignoring spaces around the link', () => {
    expect(validateWork('x = 2', '')).toEqual({})
    expect(validateWork('', ' https://youtu.be/abc ')).toEqual({})
  })
  it('limits the answer to 5000 characters', () => {
    expect(validateWork('a'.repeat(5000), '').answer).toBeUndefined()
    expect(validateWork('a'.repeat(5001), '').answer).toBeTruthy()
  })
})

describe('validatePdf', () => {
  const mb = 1024 * 1024
  it('accepts a PDF up to 10 MB', () => expect(validatePdf({ type: 'application/pdf', size: 10 * mb })).toBeNull())
  it('rejects other types', () => expect(validatePdf({ type: 'application/msword', size: 10 })).toMatch(/Only PDF/))
  it('rejects more than 10 MB', () => expect(validatePdf({ type: 'application/pdf', size: 11 * mb })).toMatch(/10 MB/))
})

describe('validateLas', () => {
  const ok = { title: 'Circles', subject_id: 's1', grade: '9', term: '2', week: '', competency: 'M9GE', objectives: '', due_date: '', body_md: '' }
  it('accepts the minimum', () => expect(validateLas(ok)).toEqual({}))
  it('rejects bad values', () =>
    expect(Object.keys(validateLas({ ...ok, title: 'ab', subject_id: '', grade: '6', term: '4', week: '21', competency: ' ' })).sort()).toEqual([
      'competency', 'grade', 'subject_id', 'term', 'title', 'week',
    ]))
})
