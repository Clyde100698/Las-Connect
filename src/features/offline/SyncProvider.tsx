import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useFeedback } from '../../components/feedback'
import { outboxDb } from '../../lib/offlineDb'
import { createOutboxItem } from '../../lib/outbox'
import { syncOutbox } from '../../lib/sync'
import type { OutboxItem } from '../../lib/types'
import { useUser } from '../auth/AuthProvider'

interface Sync {
  items: OutboxItem[]
  /** Sent in the last few seconds, so "Synced" can be shown briefly. */
  justSynced: OutboxItem[]
  submit: (work: { lasId: string; lasTitle: string; answer: string; video: string }) => Promise<void>
  syncNow: (retry?: OutboxItem) => Promise<void>
  discard: (item: OutboxItem) => Promise<void>
}

const SyncContext = createContext<Sync | null>(null)

export function useSync(): Sync {
  const value = useContext(SyncContext)
  if (!value) throw new Error('useSync must be used inside SyncProvider')
  return value
}

const NONE: OutboxItem[] = []

export function SyncProvider({ children }: { children: ReactNode }) {
  const user = useUser()
  const queryClient = useQueryClient()
  const { toast } = useFeedback()
  const [justSynced, setJustSynced] = useState<OutboxItem[]>([])

  const outbox = useQuery({ queryKey: ['outbox', user.id], queryFn: () => outboxDb.list(user.id), staleTime: Infinity })
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ['outbox', user.id] }), [queryClient, user.id])

  const run = useCallback(async () => {
    if (user.role !== 'learner' || !navigator.onLine) return
    await syncOutbox(
      user.id,
      () => void refresh(),
      (item) => {
        toast(`Synced: ${item.lasTitle}`)
        setJustSynced((all) => [...all, item])
        setTimeout(() => setJustSynced((all) => all.filter((i) => i.clientId !== item.clientId)), 5000)
        void queryClient.invalidateQueries({ queryKey: ['submissions'] })
      },
    )
    await refresh()
  }, [user.id, user.role, refresh, queryClient, toast])

  // Runs on app start and sign-in (mount), on reconnect, and when the app comes back to the front.
  useEffect(() => {
    const sync = () => void run().catch(() => undefined)
    const onVisible = () => { if (document.visibilityState === 'visible') sync() }
    sync()
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [run])

  const value = useMemo<Sync>(() => ({
    items: outbox.data ?? NONE,
    justSynced,
    async submit(work) {
      await outboxDb.enqueue(createOutboxItem({ ...work, learnerId: user.id }))
      await refresh()
      void run().catch(() => undefined)
    },
    async syncNow(retry) {
      if (!navigator.onLine) {
        toast('You are offline. Your work will be sent when you are connected.', 'error')
        return
      }
      if (retry?.state === 'failed') await outboxDb.patch(retry.clientId, { state: 'pending', error: undefined })
      await run()
    },
    async discard(item) {
      await outboxDb.remove(item.clientId)
      await refresh()
    },
  }), [outbox.data, justSynced, user.id, refresh, run, toast])

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>
}
