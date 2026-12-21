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
  const admin = user.role === 'admin'
  const allowed = admin || headed.length > 0
  const headOf = (subjectId: string) => subjectList.data?.find((s) => s.id === subjectId)?.head_id
  const query = usePaged(['las-list', 'review', tab, subjectIds], (page) =>
    listLas({ ...(tab === 'pending' ? { status: 'pending', order: 'oldest-update' } : { status: 'published' }), subjectIds }, page), allowed)
  const ids = (query.data ?? []).map((l) => l.id)
  const names = useQuery({ queryKey: ['names', ids], queryFn: () => lasNames(ids), enabled: ids.length > 0, placeholderData: (old) => old })

  if (!allowed && subjectList.isSuccess) return <EmptyState title="Only subject heads approve lessons.">The administrator chooses the head of each subject.</EmptyState>
  return (
    <>
      <PageTitle title={admin ? 'Lessons' : 'Approve lessons'} intro={admin ? 'Subject heads approve LAS. You can take down a published LAS with Archive.' : 'You decide on the LAS other teachers send in the subjects you head. Your own LAS are published when you submit them.'}>
        <Tabs<Tab> label="Show" value={tab} onChange={(t) => setParams(t === 'published' ? { tab: t } : {}, { replace: true })}
          tabs={[['pending', 'Pending'], ['published', 'Published']]} />
      </PageTitle>
      <QueryView query={query}>
        {(items) => items.length === 0 ? (
          <EmptyState title={tab === 'pending' ? 'Nothing is waiting for approval.' : 'No published LAS yet.'} />
        ) : (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.filter((l) => l.status === tab).map((las) => (
                <LasCard key={las.id} las={las}>
                  <p className="w-full text-sm text-muted">
                    By {names.data?.[las.id]?.author_name || 'Teacher'}.{' '}
                    {tab === 'pending' ? `Sent ${formatDateTime(las.updated_at)}.`
                      : las.reviewed_at && `Reviewed by ${names.data?.[las.id]?.reviewer_name || 'the subject head'}, ${formatDateTime(las.reviewed_at)}.`}
                    {admin && tab === 'pending' && (headOf(las.subject_id) ? ' Waiting for the subject head.' : <> <Link className="link" to="/school?tab=subjects">This subject has no head yet.</Link></>)}
                  </p>
                  {tab === 'pending' ? <Link className={buttonClass(admin ? 'secondary' : 'primary')} to={`/las/${las.id}`} viewTransition aria-label={`${admin ? 'Open' : 'Open and review'} ${las.title}`}>{admin ? 'Open' : 'Open and review'}</Link>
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
