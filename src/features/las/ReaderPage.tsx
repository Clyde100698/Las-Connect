import { useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Cover, LasLabel } from '../../components/Cloth'
import { Icon } from '../../components/Icon'
import { useFeedback } from '../../components/feedback'
import { Badge, Button, buttonClass, EmptyState, ErrorState, SkeletonList, usePageTitle } from '../../components/ui'
import { deleteLas, getLas, lasNames } from '../../lib/api'
import { formatDate, formatDateTime } from '../../lib/dates'
import { friendlyError } from '../../lib/errors'
import { LAS_STATUS } from '../../lib/labels'
import type { Las } from '../../lib/types'
import { useUser } from '../auth/AuthProvider'
import { useOffline } from '../offline/OfflineProvider'
import { SubmitSection } from '../submissions/SubmitSection'
import { DueDate, LasFacts, OfflineControls } from './LasBits'
import { ReviewActions } from './ReviewActions'
import { usePdfLink } from './usePdfLink'

const Markdown = lazy(() => import('../../components/Markdown'))

const SCALES = [0.9, 1, 1.15, 1.3, 1.5]
const SIZE = 'grid h-11 w-11 place-items-center rounded-xl bg-sunken font-display font-bold disabled:opacity-50'
// Kept while the app is open, so every lesson uses the size the reader picked.
let lastScale = 1

export default function ReaderPage() {
  const { id = '' } = useParams()
  const user = useUser()
  const { downloads, stateOf } = useOffline()
  const [scale, setScale] = useState(lastScale)
  const resize = (step: number) => {
    lastScale = SCALES[SCALES.indexOf(scale) + step] ?? scale
    setScale(lastScale)
  }
  const query = useQuery({ queryKey: ['las', id], queryFn: () => getLas(id) })
  const names = useQuery({ queryKey: ['names', [id]], queryFn: () => lasNames([id]) })
  const saved = downloads?.find((d) => d.id === id)
  const las = query.data ?? saved?.las
  usePageTitle(las?.title ?? 'Lesson')
  const pdf = usePdfLink(las, saved, !!query.data)

  if (!las) {
    if (query.data === null) return <EmptyState title="This resource is not available to you."><Link className="link" to="/library">Back to Library</Link></EmptyState>
    if (query.error && downloads !== undefined) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
    return <SkeletonList />
  }

  const staff = user.role !== 'learner'
  const author = names.data?.[id]?.author_name || saved?.authorName || 'Teacher'
  const reviewer = names.data?.[id]?.reviewer_name
  const gone = query.data === null || stateOf(id) === 'unpublished'

  const learner = !staff && !!user.section
  return (
    <article className={learner ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]' : 'mx-auto max-w-4xl'}>
      <div className="min-w-0 space-y-4" style={{ '--lesson-scale': scale } as CSSProperties}>
        <header className="overflow-hidden rounded-2xl bg-surface">
          <Cover subject={las.subject} seed={las.id} transition="las-cover" className="h-20 p-2.5 sm:h-24 sm:p-3"><LasLabel las={las} /></Cover>
          <div className="space-y-2 p-4 sm:p-5">
            {staff && <Badge {...LAS_STATUS[las.status]} />}
            <h1 className="text-2xl font-extrabold md:text-3xl">{las.title}</h1>
            <LasFacts las={las} />
            {las.competency && <p><span className="font-semibold">Learning competency:</span> {las.competency}</p>}
            <DueDate day={las.due_date} />
            <p className="text-sm text-muted">
              By {author}. Version {las.version}.
              {las.status === 'published' && las.published_at && ` Published ${formatDate(las.published_at)}.`}
              {las.status === 'published' && las.reviewed_at && ` Reviewed by ${reviewer || 'the administrator'}, ${formatDateTime(las.reviewed_at)}.`}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <OfflineControls id={id} published={las.status === 'published' && !gone} />
              {query.data && <AuthorActions las={query.data} />}
              {query.data && <ReviewActions key={query.data.updated_at} las={query.data} />}
            </div>
          </div>
        </header>

        {las.comment && (las.status === 'returned' || las.status === 'draft' || las.status === 'pending') && staff && (
          <div className="rounded-xl bg-danger-soft p-4">
            <p className="font-semibold text-danger">Reviewer comment</p>
            <p className="whitespace-pre-wrap">{las.comment}</p>
          </div>
        )}

        {las.objectives && (
          <section aria-labelledby="objectives" className="rounded-xl bg-brand-soft p-4">
            <h2 id="objectives" className="mb-1 text-xl">Objectives</h2>
            <p className="whitespace-pre-wrap">{las.objectives}</p>
          </section>
        )}

        {las.kind === 'typed' ? (
          las.body_md ? (
            <section aria-label="Lesson" className="rounded-xl bg-surface p-4 sm:p-5">
              <div role="group" aria-label="Text size" className="no-print mb-2 flex justify-end gap-1">
                <button type="button" className={SIZE} disabled={scale <= SCALES[0]} onClick={() => resize(-1)} aria-label="A− smaller text">A−</button>
                <button type="button" className={`${SIZE} text-xl`} disabled={scale >= SCALES[SCALES.length - 1]} onClick={() => resize(1)} aria-label="A+ larger text">A+</button>
              </div>
              <Suspense fallback={<SkeletonList rows={2} />}><Markdown text={las.body_md} /></Suspense>
            </section>
          ) : <EmptyState title="This LAS has no content yet." />
        ) : pdf.error ? (
          <ErrorState error={pdf.error} onRetry={pdf.retry} />
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface p-4">
            <Icon name="pdf" className="h-7 w-7 text-brand-text" />
            <p className="min-w-[10rem] flex-1 font-display text-lg font-bold">This lesson is a PDF</p>
            {pdf.open && pdf.download ? (
              <>
                <a className={buttonClass('primary')} href={pdf.open} target="_blank" rel="noopener noreferrer">Open PDF</a>
                <a className={buttonClass('secondary')} href={pdf.download} download={`${las.title}.pdf`}>Download</a>
              </>
            ) : (
              <Button busy disabled>Preparing the PDF</Button>
            )}
          </div>
        )}

        {/* Stays in reach while reading on a phone, and parks itself at the end of the lesson. */}
        {learner && !gone && (
          <div className="no-print pointer-events-none sticky bottom-20 z-20 flex justify-end lg:hidden">
            <a href="#submit" className={buttonClass('sun', 'pointer-events-auto shadow-xl')}>Answer this sheet</a>
          </div>
        )}
      </div>

      {learner && (
        <div className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto lg:rounded-2xl">
          {gone ? <p className="rounded-2xl bg-sunken p-5 font-semibold">This LAS is no longer published, so new work cannot be submitted.</p>
            : <SubmitSection las={las} />}
        </div>
      )}
    </article>
  )
}

function AuthorActions({ las }: { las: Las }) {
  const user = useUser()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { confirm, toast } = useFeedback()
  const [busy, setBusy] = useState(false)
  const open = las.status === 'draft' || las.status === 'pending' || las.status === 'returned'
  if (las.author_id !== user.id || !open) return null

  const remove = async () => {
    if (!(await confirm({ title: 'Delete this LAS?', body: `"${las.title}" will be deleted for good.`, confirm: 'Delete', danger: true }))) return
    setBusy(true)
    try {
      await deleteLas(las)
      toast('Deleted')
      navigate('/create', { replace: true })
      await queryClient.invalidateQueries({ queryKey: ['las-list'] })
    } catch (e) {
      toast(friendlyError(e), 'error')
      setBusy(false)
    }
  }
  return (
    <>
      <Link className={buttonClass('secondary')} to={`/create/${las.id}`}>Edit</Link>
      <Button variant="danger" busy={busy} onClick={() => void remove()}>Delete</Button>
    </>
  )
}
