import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { SubjectName, WovenBar } from '../../components/Cloth'
import { Button, Card, EmptyState, FilterSelect, PageTitle, QueryView, Section } from '../../components/ui'
import { listActivity, schoolReport, type SchoolReport } from '../../lib/api'
import { downloadCsv, toCsv } from '../../lib/csv'
import { ACTION_LABEL, gradeLabel, GRADES, LAS_STATUS, LAS_STATUSES, ROLE_LABEL, ROLES } from '../../lib/labels'
import { sectionName } from '../../lib/school'
import { ActivityList } from './ActivityList'

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)
/** Answers a section would send if every learner answered every published sheet. */
const expected = (s: SchoolReport['sections'][number]) => s.learners * s.sheets

export default function ReportsPage() {
  const [action, setAction] = useState('')
  const report = useQuery({ queryKey: ['reports'], queryFn: schoolReport })
  const activity = useQuery({ queryKey: ['activity', action, 200], queryFn: () => listActivity(action, 200), placeholderData: (old) => old })

  const exportCsv = (r: SchoolReport) => downloadCsv('las-connect-sections.csv', toCsv(
    ['Grade', 'Section', 'Learners', 'Published sheets', 'Answers sent', 'Sent, % of expected', 'Waiting to be checked'],
    r.sections.map((s) => [s.grade, s.name, s.learners, s.sheets, s.sent, percent(s.sent, expected(s)), s.waiting]),
  ))

  return (
    <>
      <PageTitle title="Reports">
        {!!report.data?.sections.length && <Button variant="secondary" onClick={() => exportCsv(report.data)}>Export sections CSV</Button>}
      </PageTitle>
      <QueryView query={report}>
        {(r) => (
          <>
            <div className="grid gap-3 md:grid-cols-3">
              <Facts title="Answers" total={r.submissions.total} rows={[['Checked', r.submissions.reviewed], ['Waiting', r.submissions.total - r.submissions.reviewed], ['Late', r.submissions.late]]} />
              <Facts title="Learning Activity Sheets" total={LAS_STATUSES.reduce((n, s) => n + (r.las[s] ?? 0), 0)} rows={LAS_STATUSES.map((s) => [LAS_STATUS[s].label, r.las[s] ?? 0] as const)} />
              <Facts title="Active users" total={ROLES.reduce((n, s) => n + (r.users[s] ?? 0), 0)} rows={ROLES.map((s) => [ROLE_LABEL[s], r.users[s] ?? 0] as const)} />
            </div>
            <Section title="Sections">
              <p className="-mt-2 mb-3 max-w-prose text-muted">How much of the published work each section has sent. 100% means every learner answered every sheet.</p>
              {r.sections.length === 0 ? <EmptyState title="No sections yet."><Link className="link" to="/school">Open School</Link></EmptyState> : (
                <div className="grid gap-3 lg:grid-cols-2">
                  {GRADES.filter((g) => r.sections.some((s) => s.grade === g)).map((g) => (
                    <Card key={g}>
                      <h3 className="mb-2 text-lg">{gradeLabel(g)}</h3>
                      <ul className="space-y-2.5">
                        {r.sections.filter((s) => s.grade === g).map((s) => (
                          <li key={s.id}>
                            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
                              <Link className="font-semibold hover:underline" to={`/school/sections/${s.id}`}>{sectionName(s)}</Link>
                              <span className="text-sm tabular-nums text-muted">{s.learners} learners, {s.waiting} waiting <span className="ml-2 font-display font-bold text-ink">{percent(s.sent, expected(s))}%</span></span>
                            </div>
                            <WovenBar value={s.sent} total={expected(s)} color="forest" label={`${sectionName(s)}: answers sent`} />
                          </li>
                        ))}
                      </ul>
                    </Card>
                  ))}
                </div>
              )}
            </Section>
            <Section title="Subjects">
              <ul className="grid gap-x-8 rounded-xl bg-surface px-4 py-1 sm:grid-cols-2 lg:grid-cols-3">
                {r.subjects.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-1">
                    <SubjectName subject={{ ...s, short: s.name }} />
                    <span className="shrink-0 text-sm tabular-nums text-muted"><span className="font-display font-bold text-ink">{s.published}</span> published{s.pending > 0 && `, ${s.pending} pending`}</span>
                  </li>
                ))}
              </ul>
            </Section>
          </>
        )}
      </QueryView>
      <Section title="Activity log" action={<div className="w-64 max-w-full"><FilterSelect label="Action" value={action} onChange={setAction} options={[['', 'All'], ...Object.entries(ACTION_LABEL)]} /></div>}>
        <p className="-mt-2 mb-3 text-muted">The latest 200 entries, in Philippine time.</p>
        <QueryView query={activity}>
          {(rows) => rows.length === 0 ? <EmptyState title="No activity yet." /> : <ActivityList rows={rows} />}
        </QueryView>
      </Section>
    </>
  )
}

function Facts({ title, total, rows }: { title: string; total: number; rows: (readonly [label: string, value: number])[] }): ReactNode {
  return (
    <Card as="section">
      <h2 className="text-base">{title}</h2>
      <p className="font-display text-3xl font-black tabular-nums">{total.toLocaleString('en-US')}</p>
      <dl className="mt-1">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-0.5">
            <dt className="text-muted">{label}</dt><dd className="font-display font-bold tabular-nums">{value.toLocaleString('en-US')}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
