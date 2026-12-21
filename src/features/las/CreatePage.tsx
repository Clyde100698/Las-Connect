import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, type IconName } from '../../components/Icon'
import { Badge, buttonClass, EmptyState, FilterSelect, LoadMore, PageTitle, QueryView } from '../../components/ui'
import { listLas } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import { LAS_STATUS, LAS_STATUSES } from '../../lib/labels'
import type { LasStatus } from '../../lib/types'
import { usePaged } from '../../lib/usePaged'
import { useUser } from '../auth/AuthProvider'
import { LasCard } from './LasBits'

export default function CreatePage() {
  const user = useUser()
  const [status, setStatus] = useState('')
  const filter = { authorId: user.id, status: (status || undefined) as LasStatus | undefined }
  const query = usePaged(['las-list', 'mine', filter], (page) => listLas(filter, page))
  return (
    <>
      <PageTitle title="Create" />
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Start to="/create/new" icon="typed" title="Type a LAS" text="Write it here with math and a live preview. Uses little data." />
        <Start to="/create/new?mode=pdf" icon="pdf" title="Upload PDF" text="Use a file you already have, up to 10 MB." />
      </div>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl">My LAS</h2>
        <div className="w-48">
          <FilterSelect label="Status" value={status} onChange={setStatus}
            options={[['', 'All'], ...LAS_STATUSES.map((s) => [s, LAS_STATUS[s].label] as const)]} />
        </div>
      </div>
      <QueryView query={query}>
        {(items) => items.length === 0 ? (
          <EmptyState title={status ? 'No LAS with this status.' : 'You have not made a LAS yet.'} />
        ) : (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((las) => (
                <LasCard key={las.id} las={las} heading="h3" badge={<Badge {...LAS_STATUS[las.status]} />}>
                  {las.status === 'returned' && las.comment && (
                    <p className="w-full rounded-xl bg-danger-soft p-3"><span className="font-semibold text-danger">Reviewer comment:</span> {las.comment}</p>
                  )}
                  <p className="w-full text-sm text-muted">Last changed {formatDateTime(las.updated_at)}</p>
                  {['draft', 'pending', 'returned'].includes(las.status) && <Link className={buttonClass('secondary')} to={`/create/${las.id}`} aria-label={`Edit ${las.title}`}>Edit</Link>}
                </LasCard>
              ))}
            </ul>
            <LoadMore query={query} />
          </>
        )}
      </QueryView>
    </>
  )
}

function Start({ to, icon, title, text }: { to: string; icon: IconName; title: string; text: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-xl bg-loom p-4 text-white hover:brightness-125">
      <Icon name={icon} className="h-8 w-8 text-gold" />
      <span><span className="block font-display text-lg font-bold">{title}</span><span className="text-sm text-white/90">{text}</span></span>
    </Link>
  )
}
