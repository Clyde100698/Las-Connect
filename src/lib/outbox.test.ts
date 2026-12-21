import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isBusinessError } from './errors'
import { downloadsDb, outboxDb } from './offlineDb'
import { createOutboxItem, processOutbox, type Send } from './outbox'
import type { DownloadRecord } from './types'

const ME = 'learner-1'
const work = (lasId: string, learnerId = ME) => ({ learnerId, lasId, lasTitle: lasId, answer: 'x = 2', video: '' })
const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, n))
const run = (send: Send, learnerId = ME) => processOutbox({ learnerId, store: outboxDb, send })

beforeEach(async () => {
  for (const id of [ME, 'learner-2']) for (const i of await outboxDb.list(id)) await outboxDb.remove(i.clientId)
})

describe('outbox', () => {
  it('sends oldest first and removes sent items', async () => {
    await outboxDb.enqueue(createOutboxItem(work('b'), at(2)))
    await outboxDb.enqueue(createOutboxItem(work('a'), at(1)))
    const sent: string[] = []
    await run(async (i) => {
      sent.push(i.lasId)
      return { kind: 'ok' }
    })
    expect(sent).toEqual(['a', 'b'])
    expect(await outboxDb.list(ME)).toEqual([])
  })

  it('keeps the item pending on a network error, and the retry reuses the same clientId', async () => {
    const item = createOutboxItem(work('a'))
    await outboxDb.enqueue(item)
    const send = vi.fn<Send>().mockResolvedValueOnce({ kind: 'retry', message: 'offline' }).mockResolvedValueOnce({ kind: 'ok' })
    await run(send)
    expect(await outboxDb.list(ME)).toMatchObject([{ clientId: item.clientId, state: 'pending', error: 'offline' }])
    await run(send)
    expect(send.mock.calls.map(([i]) => i.clientId)).toEqual([item.clientId, item.clientId])
    expect(await outboxDb.list(ME)).toEqual([])
  })

  it('keeps the item pending when sending throws, and stops until the next sync', async () => {
    await outboxDb.enqueue(createOutboxItem(work('a'), at(1)))
    await outboxDb.enqueue(createOutboxItem(work('b'), at(2)))
    const send = vi.fn<Send>().mockRejectedValue(new TypeError('Failed to fetch'))
    await run(send)
    expect(send).toHaveBeenCalledTimes(1)
    expect((await outboxDb.list(ME)).map((i) => i.state)).toEqual(['pending', 'pending'])
  })

  it('marks a business error as failed, continues with the rest, and does not resend it', async () => {
    await outboxDb.enqueue(createOutboxItem(work('a'), at(1)))
    await outboxDb.enqueue(createOutboxItem(work('b'), at(2)))
    const send = vi.fn<Send>(async (i) => (i.lasId === 'a' ? { kind: 'rejected', message: 'already reviewed' } : { kind: 'ok' }))
    await run(send)
    expect(await outboxDb.list(ME)).toMatchObject([{ lasId: 'a', state: 'failed', error: 'already reviewed' }])
    await run(send)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('recovers an item left in syncing by a closed tab', async () => {
    await outboxDb.enqueue({ ...createOutboxItem(work('a')), state: 'syncing' })
    const send = vi.fn<Send>().mockResolvedValue({ kind: 'ok' })
    await run(send)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('gives edited work a new clientId and replaces the unsent copy, even while the old one is sending', async () => {
    const first = createOutboxItem(work('a'))
    const second = createOutboxItem({ ...work('a'), answer: 'x = 3' })
    expect(second.clientId).not.toBe(first.clientId)
    await outboxDb.enqueue(first)
    await run(async () => {
      await outboxDb.enqueue(second)
      return { kind: 'retry', message: 'offline' }
    })
    expect(await outboxDb.list(ME)).toMatchObject([{ clientId: second.clientId, answer: 'x = 3', state: 'pending' }])
  })

  it("never sends another user's work", async () => {
    await outboxDb.enqueue(createOutboxItem(work('a', 'learner-2')))
    const send = vi.fn<Send>()
    await run(send)
    expect(send).not.toHaveBeenCalled()
    expect(await outboxDb.list('learner-2')).toHaveLength(1)
  })
})

describe('isBusinessError', () => {
  it('separates refusals from temporary trouble', () => {
    expect(isBusinessError({ code: 'P0001', message: 'x' })).toBe(true)
    expect(isBusinessError({ code: '23514' })).toBe(true)
    expect(isBusinessError({ code: '', message: 'TypeError: Failed to fetch' })).toBe(false)
    expect(isBusinessError({ code: 'PGRST301', message: 'JWT expired' })).toBe(false)
    expect(isBusinessError({ code: '42501' })).toBe(false)
  })
})

it("removes other users' downloads on sign-in", async () => {
  const rec = (id: string, owner: string) => ({ id, owner, savedAt: '', size: 1 }) as DownloadRecord
  await downloadsDb.put(rec('1', ME))
  await downloadsDb.put(rec('2', 'learner-2'))
  await downloadsDb.clearOthers(ME)
  expect(await downloadsDb.list('learner-2')).toEqual([])
  expect(await downloadsDb.list(ME)).toHaveLength(1)
})
