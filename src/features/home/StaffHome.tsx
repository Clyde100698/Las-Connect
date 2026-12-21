import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { buttonClass, EmptyState, QueryView, Section } from '../../components/ui'
import { countLas, listActivity, listLas, listSections, myClasses, schoolReport } from '../../lib/api'
import type { LasSummary } from '../../lib/types'
import { useSchoolYear } from '../../lib/useSchoolYear'
import { useSubjects } from '../../lib/useSubjects'
import { useUser } from '../auth/AuthProvider'
import { useHeadedSubjects } from '../auth/useIsHead'
import { ClassGrid } from '../classes/ClassGrid'
import { LasRow } from '../las/LasBits'
import { ActivityList } from '../reports/ActivityList'
import { ClassCode } from '../school/ClassCode'
import { SchoolYearLine } from './SchoolYearLine'

/** Opening panel: the one number that needs action, and the way to act on it. */
function Lead({ greeting, children }: { greeting: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-loom p-4 text-white sm:p-5">
      <h1 className="text-2xl font-extrabold md:text-3xl">{greeting}</h1>
      <SchoolYearLine className="text-white/90" />
      <div className="mt-3 flex flex-wrap gap-x-8 gap-y-2">{children}</div>
    </section>
  )
}

function Waiting({ count, label, to, action }: { count: number | undefined; label: string; to: string; action: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-display text-4xl font-black leading-none tabular-nums text-gold">{count ?? '–'}</span>
      <div>
        <p className="font-semibold">{label}</p>
        <Link to={to} viewTransition className="inline-flex min-h-[2.75rem] items-center font-semibold underline decoration-2 underline-offset-4">{action}</Link>
      </div>
    </div>
  )
}

export function TeacherHome({ greeting }: { greeting: string }) {
  const user = useUser()
  const headed = useHeadedSubjects()
  const classes = useQuery({ queryKey: ['submissions', 'classes'], queryFn: myClasses })
  const returned = useQuery({ queryKey: ['las-list', 'my-returned'], queryFn: () => listLas({ authorId: user.id, status: 'returned' }, 0) })
  const pending = useQuery({ queryKey: ['las-list', 'head-pending', headed], queryFn: () => countLas({ status: 'pending', subjectIds: headed }), enabled: headed.length > 0 })
  const sections = useQuery({ queryKey: ['sections'], queryFn: listSections })
  const advisory = (sections.data ?? []).filter((s) => s.adviser_id === user.id)
  const waiting = classes.data?.reduce((n, c) => n + c.waiting, 0)
  return (
    <>
      <Lead greeting={greeting}>
        <Waiting count={waiting} label={waiting === 1 ? 'answer to check' : 'answers to check'} to="/submissions" action="Start checking" />
        {headed.length > 0 && <Waiting count={pending.data} label="LAS to approve in your subject" to="/review" action="Approve lessons" />}
      </Lead>
      {!!returned.data?.length && (
        <Section title="Needs changes">
          <ul className="space-y-2">{returned.data.map((l) => <ReturnedRow key={l.id} las={l} />)}</ul>
        </Section>
      )}
      <Section title="My classes" action={<Link to="/create/new" className={buttonClass('primary')}><Icon name="create" />New LAS</Link>}>
        <QueryView query={classes}>
          {(list) => list.length ? <ClassGrid classes={list} /> : (
            <EmptyState title="You have no classes yet.">The school administrator assigns teachers to classes.</EmptyState>
          )}
        </QueryView>
      </Section>
      {advisory.map((s) => <Section key={s.id} title="My advisory class"><ClassCode section={s} /></Section>)}
    </>
  )
}

function ReturnedRow({ las }: { las: LasSummary }) {
  return <LasRow las={las} to={`/create/${las.id}`}>{las.comment && <p><span className="font-semibold text-danger">Reviewer comment:</span> {las.comment}</p>}</LasRow>
}

export function AdminHome({ greeting }: { greeting: string }) {
  const report = useQuery({ queryKey: ['reports'], queryFn: schoolReport })
  const activity = useQuery({ queryKey: ['activity', '', 8], queryFn: () => listActivity('', 8) })
  const { noDates } = useSchoolYear()
  const r = report.data
  // Only a subject head approves. Without one, the LAS of that subject wait.
  const noHead = r?.subjects.filter((s) => !s.head_id).reduce((n, s) => n + s.pending, 0) ?? 0
  return (
    <>
      <Lead greeting={greeting}>
        <Waiting count={r?.las.published ?? (r ? 0 : undefined)} label="LAS published" to="/review?tab=published" action="See lessons" />
        <Waiting count={r?.users.learner ?? (r ? 0 : undefined)} label={`learners in ${r?.sections.length ?? '–'} sections`} to="/school" action="Go to School" />
      </Lead>
      <SetupSteps />
      {r && r.sections.length > 0 && (r.no_teacher + r.no_section + noHead > 0 || noDates) && (
        <Section title="Needs attention">
          <ul className="space-y-2">
            {noDates && <Fix to="/school?tab=year" count={3} text="terms have no dates yet" />}
            {r.no_teacher > 0 && <Fix to="/school" count={r.no_teacher} text="classes have no teacher" />}
            {noHead > 0 && <Fix to="/school?tab=subjects" count={noHead} text={noHead === 1 ? 'LAS is waiting: its subject has no head' : 'LAS are waiting: their subject has no head'} />}
            {r.no_section > 0 && <Fix to="/users?role=learner&section=none" count={r.no_section} text="learners have no section" />}
          </ul>
        </Section>
      )}
      <Section title="Recent activity" action={<Link className="link" to="/reports">See all</Link>}>
        <QueryView query={activity}>{(rows) => rows.length ? <ActivityList rows={rows} /> : <EmptyState title="No activity yet." />}</QueryView>
      </Section>
    </>
  )
}

function Fix({ to, count, text }: { to: string; count: number; text: string }) {
  return (
    <li>
      <Link to={to} viewTransition className="flex min-h-[2.75rem] items-center gap-3 rounded-xl bg-surface px-4 py-2 hover:bg-brand-soft">
        <span className="font-display text-xl font-black tabular-nums text-danger">{count}</span>
        <span className="flex-1 font-semibold">{text}</span>
        <Icon name="next" className="h-6 w-6 text-muted" />
      </Link>
    </li>
  )
}

/** What a new school still has to do, in order. Disappears when everything is done. */
function SetupSteps() {
  const { subjects } = useSubjects()
  const sections = useQuery({ queryKey: ['sections'], queryFn: listSections })
  const report = useQuery({ queryKey: ['reports'], queryFn: schoolReport })
  if (!sections.data || !report.data) return null
  const r = report.data
  const steps = [
    { done: sections.data.length > 0, text: 'Add the sections of this school year', to: '/school' },
    { done: (r.users.teacher ?? 0) > 0, text: 'Add your teachers', to: '/users' },
    { done: sections.data.length > 0 && r.no_teacher === 0, text: 'Assign a teacher to each class', to: '/school' },
    { done: subjects.some((s) => s.head_id), text: 'Choose subject heads, so approvals do not all wait for you', to: '/school?tab=subjects' },
    { done: (r.users.learner ?? 0) > r.no_section, text: 'Share the class codes with learners', to: '/school' },
  ]
  // Once the school is running, what is left shows under Needs attention.
  if (steps.every((s) => s.done) || (steps[0].done && steps[1].done && steps[4].done)) return null
  return (
    <Section title="Set up your school">
      <ol className="overflow-hidden rounded-xl bg-surface">
        {steps.map((s) => (
          <li key={s.text} className="border-b border-line last:border-0">
            <Link to={s.to} className="flex min-h-[2.75rem] items-center gap-3 px-4 py-2 hover:bg-brand-soft">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ${s.done ? 'bg-ok-soft text-ok' : 'border-2 border-field'}`}>{s.done && <Icon name="check" />}</span>
              <span className={s.done ? 'text-muted' : 'font-semibold'}>{s.text}<span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span></span>
            </Link>
          </li>
        ))}
      </ol>
    </Section>
  )
}
