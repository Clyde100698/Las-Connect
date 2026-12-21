import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Loom } from '../../components/Cloth'
import { Badge, SkeletonList } from '../../components/ui'
import { mySubmission } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import { SYNC_STATUS } from '../../lib/labels'
import { draftKey, draftsDb } from '../../lib/offlineDb'
import { useUser } from '../auth/AuthProvider'
import { useCloth } from '../home/useCloth'
import { useSync } from '../offline/SyncProvider'
import { SubmitForm } from './SubmitForm'
import { ScoreAndFeedback, VideoLink, WorkBadges } from './WorkBits'

/** Submit Work beside the lesson. Shows unsent work first, then what the server has. */
export function SubmitSection({ las }: { las: { id: string; title: string } }) {
  const user = useUser()
  const { hash } = useLocation()
  const { items, justSynced } = useSync()
  const ref = useRef<HTMLElement>(null)
  const [celebrate, setCelebrate] = useState(false)
  const key = draftKey(user.id, las.id)
  const query = useQuery({ queryKey: ['submissions', 'mine', las.id], queryFn: () => mySubmission(user.id, las.id) })
  const draft = useQuery({ queryKey: ['draft', key], queryFn: () => draftsDb.get(key), staleTime: Infinity, gcTime: 0, retry: false })
  const ready = (query.data !== undefined || !!query.error) && !draft.isPending

  useEffect(() => {
    if (ready && hash === '#submit') ref.current?.scrollIntoView()
  }, [ready, hash])

  const queued = items.find((i) => i.lasId === las.id)
  const synced = justSynced.find((i) => i.lasId === las.id)
  if (synced && !celebrate) setCelebrate(true)
  const local = queued ?? synced
  const sent = query.data ?? null

  let content
  if (!ready) content = <SkeletonList rows={1} />
  else if (!queued && sent?.status === 'reviewed') {
    content = (
      <div className="space-y-4">
        <p className="flex flex-wrap items-center gap-2">Submitted {formatDateTime(sent.submitted_at)} <WorkBadges work={sent} /></p>
        <ScoreAndFeedback work={sent} />
        {sent.answer_text && <p className="whitespace-pre-wrap rounded-xl bg-sunken p-4">{sent.answer_text}</p>}
        {sent.video_url && <VideoLink url={sent.video_url} label="Watch my video" />}
        <p className="text-sm text-muted">This work was reviewed, so it can no longer be changed. Ask your teacher to reopen it if you need to.</p>
      </div>
    )
  } else {
    const base = local ? { answer: local.answer, video: local.video }
      : sent ? { answer: sent.answer_text, video: sent.video_url ?? '' } : undefined
    content = (
      <div className="space-y-4">
        {queued && (
          <div className="space-y-1">
            <Badge {...SYNC_STATUS[queued.state]} />
            <p>{queued.state === 'failed' ? queued.error : 'Your work is saved on this device. It is not submitted until it is sent.'}</p>
          </div>
        )}
        {!queued && synced && <Badge {...SYNC_STATUS.synced} />}
        {!local && sent && <p className="flex flex-wrap items-center gap-2">Submitted {formatDateTime(sent.submitted_at)} <WorkBadges work={sent} /></p>}
        {!local && !sent && query.error !== null && <p className="text-muted">Could not check for earlier work because there is no connection. If you already submitted, this will replace it.</p>}
        {/* The key is the id of the work itself, so sending it does not reset what is on screen. */}
        <SubmitForm key={local?.clientId ?? sent?.client_submission_id ?? 'new'} las={las} base={base} draft={draft.data} draftKey={key} sent={!!sent || !!synced} />
      </div>
    )
  }

  return (
    <section ref={ref} id="submit" aria-labelledby="submit-title" className="scroll-mt-4 overflow-hidden rounded-xl bg-surface">
      {celebrate && !queued && <Woven lasId={las.id} />}
      <div className="p-4">
        <h2 id="submit-title" className="mb-3 text-xl">Submit Work</h2>
        {content}
      </div>
    </section>
  )
}

/** Shown once the server has the work: the new band is woven into the learner's cloth. */
function Woven({ lasId }: { lasId: string }) {
  const { bands, total, done, ready } = useCloth()
  if (!ready || !bands.some((b) => b.id === lasId)) return null
  return (
    <div role="status" className="bg-loom text-white">
      <Loom bands={bands} total={total} fresh={lasId} className="h-14 !rounded-none" />
      <div className="p-4">
        <p className="font-display text-xl font-bold">Woven in.</p>
        <p className="text-white/90">Your teacher has it. That makes {done} of {total} sheets.</p>
        <Link to="/" viewTransition className="mt-2 inline-flex min-h-[2.75rem] items-center font-semibold text-gold underline underline-offset-4">See what is next</Link>
      </div>
    </div>
  )
}
