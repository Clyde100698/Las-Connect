import type { ReactNode } from 'react'
import { Link, useViewTransitionState } from 'react-router-dom'
import { Cover, LasLabel, SubjectName } from '../../components/Cloth'
import { Icon } from '../../components/Icon'
import { useFeedback } from '../../components/feedback'
import { Badge, Button } from '../../components/ui'
import { dueLabel, formatDay } from '../../lib/dates'
import { gradeLabel, KIND_LABEL, OFFLINE_STATUS } from '../../lib/labels'
import type { LasKind, LasSummary } from '../../lib/types'
import { useOffline } from '../offline/OfflineProvider'

export function KindTag({ kind }: { kind: LasKind }) {
  return <span className="inline-flex items-center gap-1"><Icon name={kind} className="h-4 w-4" />{KIND_LABEL[kind]}</span>
}

export function LasFacts({ las }: { las: Pick<LasSummary, 'subject' | 'grade' | 'term' | 'week' | 'kind'> }) {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
      <SubjectName subject={las.subject} />
      <span>{gradeLabel(las.grade)}</span>
      <span>Term {las.term}</span>
      {las.week !== null && <span>Week {las.week}</span>}
      <KindTag kind={las.kind} />
    </p>
  )
}

export function DueDate({ day }: { day: string | null }) {
  if (!day) return null
  const { text, overdue } = dueLabel(day)
  return (
    <p>
      Due {formatDay(day)} <span className={overdue ? 'font-semibold text-danger' : 'font-semibold text-warn'}>({text})</span>
    </p>
  )
}

/** A LAS as a piece of cloth. The whole card opens the LAS; `children` holds extra controls. */
export function LasCard({ las, to = `/las/${las.id}`, badge, children, heading: Heading = 'h2' }: {
  las: LasSummary
  to?: string
  badge?: ReactNode
  children?: ReactNode
  heading?: 'h2' | 'h3'
}) {
  // Only the card being opened is named, so a long list stays quick.
  const gliding = useViewTransitionState(`/las/${las.id}`)
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-xl bg-surface">
      <Cover subject={las.subject} seed={las.id} transition={gliding ? 'las-cover' : undefined} className="h-[4.5rem] p-2">
        <LasLabel las={las} />
      </Cover>
      <div className="flex flex-1 flex-col gap-1 p-3">
        {badge && <div>{badge}</div>}
        <Heading className="text-lg">
          <Link to={to} viewTransition className="after:absolute after:inset-0 group-hover:underline">{las.title}</Link>
        </Heading>
        {las.competency && <p className="line-clamp-1 text-sm text-muted">{las.competency}</p>}
        <DueDate day={las.due_date} />
        {children && <div className="relative z-10 mt-auto flex flex-wrap items-center gap-1 pt-1">{children}</div>}
      </div>
    </li>
  )
}

/** One LAS on a single line, with a small piece of its cloth. */
export function LasRow({ las, to = `/las/${las.id}`, children }: { las: LasSummary; to?: string; children?: ReactNode }) {
  return (
    <li>
      <Link to={to} viewTransition className="flex items-center gap-3 rounded-xl bg-surface p-2 hover:bg-brand-soft">
        <Cover subject={las.subject} seed={las.id} className="h-12 w-12 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="font-display font-bold leading-snug">{las.title}</p>
          <p className="text-sm text-muted">{las.subject?.short}, {gradeLabel(las.grade)}, Term {las.term}{las.week !== null && `, Week ${las.week}`}</p>
          {children ?? <DueDate day={las.due_date} />}
        </div>
        <Icon name="next" className="h-6 w-6 text-muted" />
      </Link>
    </li>
  )
}

/** Offline state and its buttons. Only published LAS can be saved. */
export function OfflineControls({ id, published }: { id: string; published: boolean }) {
  const { stateOf, download, remove } = useOffline()
  const { confirm } = useFeedback()
  const state = stateOf(id)
  const askRemove = async () => {
    if (await confirm({ title: 'Remove this download?', body: 'It will be removed from this device. You can download it again while it is published.', confirm: 'Remove', danger: true })) await remove(id)
  }
  if (state === 'none' && !published) return null
  return (
    <>
      <Badge {...OFFLINE_STATUS[state]} />
      {(state === 'none' || state === 'downloading') && (
        <Button variant="quiet" busy={state === 'downloading'} onClick={() => void download(id)}>
          {state === 'none' && <Icon name="offline" />}{state === 'downloading' ? 'Downloading' : 'Download for Offline'}
        </Button>
      )}
      {state === 'update' && <Button variant="secondary" onClick={() => void download(id)}>Download update</Button>}
      {(state === 'available' || state === 'update' || state === 'unpublished') && (
        <Button variant="quiet" onClick={() => void askRemove()}>Remove offline</Button>
      )}
    </>
  )
}
