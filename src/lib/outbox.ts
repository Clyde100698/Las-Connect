import type { OutboxStore } from './offlineDb'
import type { OutboxItem } from './types'

export type SendResult =
  | { kind: 'ok' }
  /** Network down, session expired, server trouble: keep the item and try again later. */
  | { kind: 'retry'; message: string }
  /** The server refused the work itself: the learner must edit or discard it. */
  | { kind: 'rejected'; message: string }

export type Send = (item: OutboxItem) => Promise<SendResult>

export interface NewWork {
  learnerId: string
  lasId: string
  lasTitle: string
  answer: string
  video: string
}

/** New or edited work always gets a new clientId. Only retries of the same work reuse one. */
export function createOutboxItem(work: NewWork, now: Date = new Date()): OutboxItem {
  return {
    ...work,
    answer: work.answer.trim(),
    video: work.video.trim(),
    clientId: crypto.randomUUID(),
    createdAt: now.toISOString(),
    state: 'pending',
  }
}

interface ProcessOptions {
  learnerId: string
  store: OutboxStore
  send: Send
  onChange?: () => void
  onSynced?: (item: OutboxItem) => void
}

/**
 * Send queued work one item at a time, oldest first.
 * Must run under a lock (see sync.ts), so an item found in `syncing` was left by a closed tab and is retried.
 */
export async function processOutbox({ learnerId, store, send, onChange, onSynced }: ProcessOptions): Promise<void> {
  for (const item of await store.list(learnerId)) {
    if (item.state === 'failed') continue
    if (!(await store.patch(item.clientId, { state: 'syncing', error: undefined }))) continue
    onChange?.()

    let result: SendResult
    try {
      result = await send(item)
    } catch {
      result = { kind: 'retry', message: 'Could not send yet. It will be sent again later.' }
    }

    if (result.kind === 'ok') {
      await store.remove(item.clientId)
      onSynced?.(item)
    } else {
      await store.patch(item.clientId, {
        state: result.kind === 'rejected' ? 'failed' : 'pending',
        error: result.message,
      })
    }
    onChange?.()
    if (result.kind === 'retry') return
  }
}
