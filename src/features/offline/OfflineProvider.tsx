import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useFeedback } from '../../components/feedback'
import { getLas, lasNames, lasVersions, signedUrl } from '../../lib/api'
import { UserError } from '../../lib/errors'
import type { OfflineState } from '../../lib/labels'
import { downloadsDb } from '../../lib/offlineDb'
import type { DownloadRecord } from '../../lib/types'
import { useUser } from '../auth/AuthProvider'

interface Offline {
  downloads: DownloadRecord[] | undefined
  error: unknown
  refetch: () => void
  stateOf: (id: string) => OfflineState
  download: (id: string) => Promise<void>
  remove: (id: string) => Promise<void>
  removeAll: () => Promise<void>
}

const OfflineContext = createContext<Offline | null>(null)

export function useOffline(): Offline {
  const value = useContext(OfflineContext)
  if (!value) throw new Error('useOffline must be used inside OfflineProvider')
  return value
}

async function fetchRecord(id: string, owner: string): Promise<DownloadRecord> {
  const las = await getLas(id)
  if (!las || las.status !== 'published') throw new UserError('This LAS is no longer published.')
  const names = await lasNames([id])
  let blob: Blob | undefined
  if (las.kind === 'pdf') {
    if (!las.file_path) throw new Error('missing file')
    const response = await fetch(await signedUrl(las.file_path))
    if (!response.ok) throw new Error(`download ${response.status}`)
    blob = await response.blob()
    if (blob.size === 0 || blob.type !== 'application/pdf') throw new Error('incomplete download')
  }
  const size = blob?.size ?? new Blob([JSON.stringify(las)]).size
  return { id, owner, savedAt: new Date().toISOString(), size, authorName: names[id]?.author_name ?? null, las, blob }
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  const user = useUser()
  const queryClient = useQueryClient()
  const { toast } = useFeedback()
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())

  const list = useQuery({ queryKey: ['downloads', user.id], queryFn: () => downloadsDb.list(user.id), staleTime: Infinity })
  const ids = (list.data ?? []).map((d) => d.id)
  const versions = useQuery({
    queryKey: ['versions', ids],
    queryFn: async () => new Map((await lasVersions(ids)).map((v) => [v.id, v])),
    enabled: ids.length > 0 && navigator.onLine,
  })

  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ['downloads', user.id] }), [queryClient, user.id])

  const download = useCallback(async (id: string) => {
    setBusy((b) => new Set(b).add(id))
    try {
      // The record is written once, complete. A failed download never leaves a partial copy,
      // and a failed update keeps the older copy.
      const record = await fetchRecord(id, user.id)
      await downloadsDb.put(record)
      void navigator.storage?.persist?.().catch(() => undefined)
      await refresh()
      await queryClient.invalidateQueries({ queryKey: ['versions'] })
      toast('Available offline')
    } catch (e) {
      const full = e instanceof DOMException && e.name === 'QuotaExceededError'
      toast(
        full ? 'Your device is out of space. Remove old downloads in the Offline tab, then try again.'
        : e instanceof UserError ? e.message
        : 'Download failed. Try again.',
        'error',
      )
    } finally {
      setBusy((b) => {
        const next = new Set(b)
        next.delete(id)
        return next
      })
    }
  }, [user.id, refresh, queryClient, toast])

  const value = useMemo<Offline>(() => ({
    downloads: list.data,
    error: list.error,
    refetch: () => void list.refetch(),
    stateOf(id) {
      if (busy.has(id)) return 'downloading'
      const saved = list.data?.find((d) => d.id === id)
      if (!saved) return 'none'
      if (!versions.data) return 'available'
      const server = versions.data.get(id)
      if (!server || server.status !== 'published') return 'unpublished'
      return server.version > saved.las.version ? 'update' : 'available'
    },
    download,
    async remove(id) {
      await downloadsDb.remove(id)
      await refresh()
    },
    async removeAll() {
      await downloadsDb.clear()
      await refresh()
    },
  }), [list, versions.data, busy, download, refresh])

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>
}
