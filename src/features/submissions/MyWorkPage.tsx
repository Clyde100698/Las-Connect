import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useFeedback } from '../../components/feedback'
import { Badge, Button, Card, EmptyState, LoadMore, Modal, PageTitle, QueryView } from '../../components/ui'
import { lasNames, mySubmissions } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import { SYNC_STATUS } from '../../lib/labels'
import type { OutboxItem } from '../../lib/types'
import { usePaged } from '../../lib/usePaged'
import { useUser } from '../auth/AuthProvider'
import { useSync } from '../offline/SyncProvider'
import { SubmitForm } from './SubmitForm'
import { ScoreAndFeedback, VideoLink, WorkBadges } from './WorkBits'

export default function MyWorkPage() {
  const user = useUser()
  const { items, justSynced, syncNow, discard } = useSync()
  const { confirm } = useFeedback()
  const [editing, setEditing] = useState<OutboxItem | null>(null)
  const [busy, setBusy] = useState(false)
  const sent = usePaged(['submissions', 'mine-all'], (page) => mySubmissions(user.id, page))
  const ids = (sent.data ?? []).map((s) => s.las_id)
  const names = useQuery({ queryKey: ['names', ids], queryFn: () => lasNames(ids), enabled: ids.length > 0, placeholderData: (old) => old })

  const sync = async (item?: OutboxItem) => {
    setBusy(true)
    await syncNow(item).catch(() => undefined)
    setBusy(false)
  }
  const askDiscard = async (item: OutboxItem) => {
    if (await confirm({ title: 'Discard this work?', body: `Your unsent work for "${item.lasTitle}" will be deleted from this device.`, confirm: 'Discard', danger: true })) {
      await discard(item)
    }
  }

  return (
    <>
      <PageTitle title="My Work" />
      <section aria-labelledby="waiting" className="mb-6">
        <h2 id="waiting" className="mb-3 text-xl">Waiting to send</h2>
        {items.length + justSynced.length === 0 ? (
          <EmptyState title="Nothing is waiting. All your work has been sent." />
        ) : (
          <ul className="space-y-3">
            {justSynced.map((item) => (
              <Card as="li" key={item.clientId} className="flex items-center justify-between gap-3">
                <span className="font-semibold">{item.lasTitle}</span><Badge {...SYNC_STATUS.synced} />
              </Card>
            ))}
            {items.map((item) => (
              <Card as="li" key={item.clientId}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg">{item.lasTitle}</h3>
                  <Badge {...SYNC_STATUS[item.state]} />
                </div>
                <p className="text-muted">Saved {formatDateTime(item.createdAt)}</p>
                {item.error && <p className={item.state === 'failed' ? 'mt-1 font-medium text-danger' : 'mt-1 text-muted'}>{item.error}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button busy={busy || item.state === 'syncing'} onClick={() => void sync(item)}>Sync Now</Button>
                  <Button variant="secondary" disabled={item.state === 'syncing'} onClick={() => setEditing(item)}>Edit</Button>
                  <Button variant="danger" disabled={item.state === 'syncing'} onClick={() => void askDiscard(item)}>Discard</Button>
                </div>
              </Card>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sent">
        <h2 id="sent" className="mb-3 text-xl">Sent</h2>
        <QueryView query={sent}>
          {(rows) => rows.length === 0 ? (
            <EmptyState title="You have not submitted any work yet."><Link className="link" to="/library">Open the Library</Link></EmptyState>
          ) : (
            <>
              <ul className="grid gap-3 md:grid-cols-2">
                {rows.map((s) => (
                  <Card as="li" key={s.id} className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="text-lg"><Link className="hover:underline" to={`/las/${s.las_id}`}>{names.data?.[s.las_id]?.title ?? 'Learning Activity Sheet'}</Link></h3>
                      <WorkBadges work={s} />
                    </div>
                    <p className="text-muted">Submitted {formatDateTime(s.submitted_at)}</p>
                    <ScoreAndFeedback work={s} />
                    {s.video_url && <VideoLink url={s.video_url} label="Watch my video" />}
                  </Card>
                ))}
              </ul>
              <LoadMore query={sent} />
            </>
          )}
        </QueryView>
      </section>

      {editing && (
        <Modal wide title={`Edit: ${editing.lasTitle}`} onClose={() => setEditing(null)}>
          <SubmitForm las={{ id: editing.lasId, title: editing.lasTitle }} base={editing} onDone={() => setEditing(null)} />
        </Modal>
      )}
    </>
  )
}
