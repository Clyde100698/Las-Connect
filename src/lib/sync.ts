import { friendlyError, isBusinessError } from './errors'
import { outboxDb } from './offlineDb'
import { processOutbox, type Send, type SendResult } from './outbox'
import { supabase } from './supabase'
import type { OutboxItem } from './types'

const TIMEOUT_MS = 30_000

const sendWork: Send = async (item): Promise<SendResult> => {
  const { data } = await supabase.auth.getSession()
  if (data.session?.user.id !== item.learnerId) {
    return {
      kind: 'retry',
      message: navigator.onLine ? 'Please sign in again to send this work.' : 'Waiting for an internet connection.',
    }
  }
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  try {
    const { error } = await supabase
      .rpc('submit_work', {
        p_client_id: item.clientId,
        p_las_id: item.lasId,
        p_answer: item.answer,
        p_video: item.video,
        p_created_at: item.createdAt,
      })
      .abortSignal(abort.signal)
    if (!error) return { kind: 'ok' }
    return isBusinessError(error)
      ? { kind: 'rejected', message: error.message }
      : { kind: 'retry', message: friendlyError(error) }
  } finally {
    clearTimeout(timer)
  }
}

let tail: Promise<void> = Promise.resolve()

/** Runs are queued: one at a time in this tab, and (Web Locks) one at a time across tabs. */
export function syncOutbox(learnerId: string, onChange: () => void, onSynced: (item: OutboxItem) => void): Promise<void> {
  const run = () => processOutbox({ learnerId, store: outboxDb, send: sendWork, onChange, onSynced })
  const next = tail.then(async () => {
    if (navigator.locks) await navigator.locks.request('las-connect-sync', run)
    else await run()
  })
  tail = next.catch(() => undefined)
  return next
}
