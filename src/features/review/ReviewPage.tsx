import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { buttonClass, EmptyState, LoadMore, PageTitle, QueryView, Tabs } from '../../components/ui'
import { lasNames, listLas } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import { usePaged } from '../../lib/usePaged'
import { useSubjects } from '../../lib/useSubjects'
import { useUser } from '../auth/AuthProvider'
import { useHeadedSubjects } from '../auth/useIsHead'
import { LasCard } from '../las/LasBits'
import { ReviewActions } from '../las/ReviewActions'

type Tab = 'pending' | 'published'

export default function ReviewPage() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('tab') === 'published' ? 'published' : 'pending'
  const user = useUser()
  const headed = useHeadedSubjects()
  const { query: subjectList } = useSubjects()
  const subjectIds = user.role === 'admin' ? undefined : headed
  const allowed = user.role === 'admin' || headed.length > 0
  const query = usePaged(['las-list', 'review', tab, subjectIds], (page) =>
    listLas({ ...(tab === 'pending' ? { status: 'pending', order: 'oldest-update' } : { status: 'published' }), subjectIds }, page), allowed)
  const ids = (query.data ?? []).map((l) => l.id)
  const names = useQuery({ queryKey: ['names', ids], queryFn: () => lasNames(ids), enabled: ids.length > 0, placeholderData: (old) => old })

  if (!allowed && subjectList.isSuccess) return <EmptyState title="Only subject heads approve lessons.">The administrator chooses the head of each subject.</EmptyState>
  return (
    <>
      <PageTitle title="Approve lessons" intro={headed.length > 0 ? 'You decide on the LAS of the subjects you head. Your own LAS go to the administrator.' : undefined}>
        <Tabs<Tab> label="Show" value={tab} onChange={(t) => setParams(t === 'published' ? { tab: t } : {}, { replace: true })}
          tabs={[['pending', 'Pending'], ['published', 'Published']]} />
      </PageTitle>
      <QueryView query={query}>
        {(items) => items.length === 0 ? (
          <EmptyState title={tab === 'pending' ? 'Nothing is waiting for review.' : 'No published LAS yet.'} />
        ) : (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.filter((l) => l.status === tab).map((las) => (
                <LasCard key={las.id} las={las}>
                  <p className="w-full text-sm text-muted">
                    By {names.data?.[las.id]?.author_name || 'Teacher'}.{' '}
                    {tab === 'pending' ? `Sent ${formatDateTime(las.updated_at)}.`
                      : las.reviewed_at && `Reviewed by ${names.data?.[las.id]?.reviewer_name || 'the administrator'}, ${formatDateTime(las.reviewed_at)}.`}
                  </p>
                  {tab === 'pending' ? <Link className={buttonClass('primary')} to={`/las/${las.id}`} viewTransition aria-label={`Open and review ${las.title}`}>Open and review</Link>
                    : <ReviewActions las={las} />}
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
