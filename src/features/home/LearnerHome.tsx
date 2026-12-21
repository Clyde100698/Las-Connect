import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Cover, FabricLabel, LasLabel, Loom, WovenBar } from '../../components/Cloth'
import { buttonClass, Card, EmptyState, QueryView, Section } from '../../components/ui'
import { lasNames, mySubmissions, myTodo } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import { sectionName } from '../../lib/school'
import type { LasSummary, MySubject } from '../../lib/types'
import { useUser } from '../auth/AuthProvider'
import { JoinForm } from '../auth/JoinPage'
import { DueDate, LasRow } from '../las/LasBits'
import { useSync } from '../offline/SyncProvider'
import { ScoreAndFeedback } from '../submissions/WorkBits'
import { SchoolYearLine } from './SchoolYearLine'
import { useCloth } from './useCloth'

export function LearnerHome({ greeting }: { greeting: string }) {
  const user = useUser()
  if (!user.section) {
    return (
      <>
        <h1 className="text-2xl font-extrabold md:text-3xl">{greeting}</h1>
        <SchoolYearLine className="mt-2 text-muted" />
        <Card className="mt-4">
          <h2 className="mb-1 text-xl">Join your section</h2>
          <p className="mb-4 max-w-prose text-muted">Type the class code from your adviser. Your lessons appear right after.</p>
          <JoinForm />
        </Card>
      </>
    )
  }
  return <Weaving greeting={greeting} section={sectionName(user.section)} />
}

function Weaving({ greeting, section }: { greeting: string; section: string }) {
  const { items } = useSync()
  const { learning, bands, total, done, ready } = useCloth()
  const todo = useQuery({ queryKey: ['submissions', 'todo'], queryFn: () => myTodo(8) })
  const tag = (id: string) => learning.data?.find((s) => s.subject_id === id) ?? null
  const sheets: LasSummary[] | undefined = todo.data?.map((l) => ({ ...l, subject: tag(l.subject_id) }))
  const next = sheets?.[0]

  return (
    <>
      <section className="overflow-hidden rounded-2xl bg-loom text-white">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 px-4 pt-4 sm:px-5">
          <div>
            <h1 className="text-2xl font-extrabold md:text-3xl">{greeting}</h1>
            <p className="font-semibold text-white/90">{section}</p>
            <SchoolYearLine className="text-white/90" />
          </div>
          <p className={`font-display font-bold leading-tight ${ready ? '' : 'invisible'}`}>
            <span className="text-3xl font-black tabular-nums text-gold">{done}</span> of {total} sheets woven
          </p>
        </div>
        <Loom bands={bands} total={total} className="mt-3 h-14 !rounded-none sm:h-20" />
        <p className="px-4 py-2.5 text-sm text-white/90 sm:px-5">
          {ready && total > 0 && done >= total ? 'Your cloth is complete. New sheets will lengthen it.' : 'Every sheet you send adds a band to your cloth.'}
        </p>
      </section>

      {items.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-warn-soft p-3">
          <p className="font-semibold text-warn">{items.length === 1 ? '1 answer is' : `${items.length} answers are`} waiting to send from this device.</p>
          <Link className={buttonClass('secondary')} to="/my-work">Open My Work</Link>
        </div>
      )}

      <Section title="Next up">
        <QueryView query={{ ...todo, data: sheets }}>
          {(list) => !next ? (
            <EmptyState title="All caught up."><Link className="link" to="/library">Look back through the Library</Link></EmptyState>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="flex flex-col overflow-hidden rounded-xl bg-surface">
                <Cover subject={next.subject} seed={next.id} className="h-20 p-2.5"><LasLabel las={next} /></Cover>
                <div className="flex flex-1 flex-col items-start gap-1.5 p-4">
                  <h3 className="text-xl">{next.title}</h3>
                  <DueDate day={next.due_date} />
                  <Link to={`/las/${next.id}`} viewTransition className={buttonClass('sun', 'mt-2')}>Start this sheet</Link>
                </div>
              </div>
              {list.length > 1 && <ul className="space-y-2">{list.slice(1, 5).map((l) => <LasRow key={l.id} las={l} />)}</ul>}
            </div>
          )}
        </QueryView>
      </Section>

      {/* Each part stays hidden until the one above has its final height, so nothing jumps while a learner is tapping. */}
      <div hidden={todo.isLoading}>
        <Section title="My subjects">
          <QueryView query={learning}>
            {(list) => list.length === 0 ? <EmptyState title="Your section has no subjects yet." /> : (
              <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">{list.map((s) => <SubjectTile key={s.subject_id} subject={s} />)}</ul>
            )}
          </QueryView>
        </Section>
        <div hidden={learning.isLoading}><Reviewed /></div>
      </div>
    </>
  )
}

function SubjectTile({ subject }: { subject: MySubject }) {
  return (
    <li>
      <Link to={`/library?subject=${subject.subject_id}`} viewTransition className="flex h-full flex-col overflow-hidden rounded-xl bg-surface hover:bg-brand-soft">
        <Cover subject={subject} seed={subject.subject_id} className="flex-1 p-2 pb-5">
          <FabricLabel subject={subject} className="w-fit font-display font-bold leading-tight">{subject.name}</FabricLabel>
        </Cover>
        <div className="space-y-1 p-3">
          <WovenBar value={subject.submitted} total={subject.published} color={subject.color} label={`${subject.name}: sheets sent`} />
          <p className="font-semibold tabular-nums">{subject.submitted} of {subject.published} sent</p>
          <p className="text-sm text-muted">{subject.teacher_name ?? 'No teacher assigned yet'}</p>
        </div>
      </Link>
    </li>
  )
}

function Reviewed() {
  const user = useUser()
  const reviewed = useQuery({
    queryKey: ['submissions', 'reviewed-recent'],
    queryFn: async () => {
      const work = await mySubmissions(user.id, 0, { status: 'reviewed', size: 3 })
      return { work, names: await lasNames(work.map((s) => s.las_id)) }
    },
  })
  return (
    <Section title="Back from your teachers">
      <QueryView query={reviewed} rows={1}>
        {({ work, names }) => work.length === 0 ? <EmptyState title="Scores and feedback will show here." /> : (
          <ul className="grid gap-3 md:grid-cols-3">
            {work.map((s) => (
              <Card as="li" key={s.id} className="space-y-2">
                <h3 className="text-lg"><Link className="hover:underline" to={`/las/${s.las_id}#submit`}>{names[s.las_id]?.title ?? 'Learning Activity Sheet'}</Link></h3>
                <ScoreAndFeedback work={s} />
                {s.reviewed_at && <p className="text-sm text-muted">Reviewed {formatDate(s.reviewed_at)}</p>}
              </Card>
            ))}
          </ul>
        )}
      </QueryView>
    </Section>
  )
}
