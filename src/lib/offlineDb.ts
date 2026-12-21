import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Draft, DownloadRecord, OutboxItem } from './types'

interface LasConnectDb extends DBSchema {
  downloads: { key: string; value: DownloadRecord }
  outbox: { key: string; value: OutboxItem; indexes: { learner: string } }
  drafts: { key: string; value: Draft }
}

let dbPromise: Promise<IDBPDatabase<LasConnectDb>> | null = null

function db() {
  dbPromise ??= openDB<LasConnectDb>('las-connect', 2, {
    upgrade(d, from) {
      if (from < 2) d.createObjectStore('drafts', { keyPath: 'key' })
      if (from >= 1) return
      d.createObjectStore('downloads', { keyPath: 'id' })
      d.createObjectStore('outbox', { keyPath: 'clientId' }).createIndex('learner', 'learnerId')
    },
    terminated() {
      dbPromise = null
    },
  }).catch((e: unknown) => {
    dbPromise = null
    throw e
  })
  return dbPromise
}

export const downloadsDb = {
  async list(owner: string): Promise<DownloadRecord[]> {
    const all = await (await db()).getAll('downloads')
    return all.filter((d) => d.owner === owner).sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  },
  async put(record: DownloadRecord): Promise<void> {
    await (await db()).put('downloads', record)
  },
  async remove(id: string): Promise<void> {
    await (await db()).delete('downloads', id)
  },
  async clear(): Promise<void> {
    await (await db()).clear('downloads')
  },
  /** A different user signed in: this device must not keep someone else's files. */
  async clearOthers(owner: string): Promise<void> {
    const tx = (await db()).transaction('downloads', 'readwrite')
    for (const d of await tx.store.getAll()) if (d.owner !== owner) await tx.store.delete(d.id)
    await tx.done
  },
}

export const outboxDb = {
  async list(learnerId: string): Promise<OutboxItem[]> {
    const items = await (await db()).getAllFromIndex('outbox', 'learner', learnerId)
    return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  },
  /** Queue work. One unsent item per LAS: newer work replaces older unsent work for the same LAS. */
  async enqueue(item: OutboxItem): Promise<void> {
    const tx = (await db()).transaction('outbox', 'readwrite')
    for (const old of await tx.store.index('learner').getAll(item.learnerId)) {
      if (old.lasId === item.lasId) await tx.store.delete(old.clientId)
    }
    await tx.store.put(item)
    await tx.done
  },
  /** Change an item only if it is still queued, so a discarded or replaced item never comes back. */
  async patch(clientId: string, change: Partial<OutboxItem>): Promise<boolean> {
    const tx = (await db()).transaction('outbox', 'readwrite')
    const item = await tx.store.get(clientId)
    if (item) await tx.store.put({ ...item, ...change })
    await tx.done
    return item !== undefined
  },
  async remove(clientId: string): Promise<void> {
    await (await db()).delete('outbox', clientId)
  },
}

export const draftKey = (learnerId: string, lasId: string) => `${learnerId}:${lasId}`

export const draftsDb = {
  async get(key: string): Promise<Draft | null> {
    return (await (await db()).get('drafts', key)) ?? null
  },
  async put(draft: Draft): Promise<void> {
    await (await db()).put('drafts', draft)
  },
  async remove(key: string): Promise<void> {
    await (await db()).delete('drafts', key)
  },
}

export type OutboxStore = typeof outboxDb
