import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Cover, FabricLabel } from '../../components/Cloth'
import { Button, buttonClass, EmptyState, QueryView, Tabs, usePageTitle } from '../../components/ui'
import { classProgress, getClass, pastProgress, type ClassInfo, type ClassProgress } from '../../lib/api'
import { downloadCsv, toCsv } from '../../lib/csv'
import { sectionName } from '../../lib/school'
import { useFilters } from '../../lib/useFilters'
import { useSchoolYear } from '../../lib/useSchoolYear'
import { useUser } from '../auth/AuthProvider'

type TermTab = '1' | '2' | '3'

export default function ClassPage() {
  const { id = '' } = useParams()
  const query = useQuery({ queryKey: ['class', id], queryFn: () => getClass(id) })
  return <QueryView query={query}>{(cls) => (cls?.section ? <ClassView cls={cls} /> : <EmptyState title="This class was not found."><Link className="link" to="/classes">Back to Classes</Link></EmptyState>)}</QueryView>
}

function ClassView({ cls }: { cls: ClassInfo }) {
  const { get, set } = useFilters()
  const closed = cls.section?.active === false
  const { now, ready, years, year } = useSchoolYear(cls.section?.school_year)
  const past = closed && years.find((y) => y.name === year)?.status !== 'upcoming'
  const term = (['1', '2', '3'].includes(get('term')) ? get('term') : String(now?.term ?? 1)) as TermTab
  const teaches = useUser().role === 'teacher'
  const grade = cls.section?.grade ?? 7
  const name = cls.section ? sectionName(cls.section) : ''
  const subject = cls.subject?.name ?? ''
  usePageTitle(`${name} ${subject}`)
  const progress = useQuery({
    queryKey: ['submissions', 'class', cls.id, term, past],
    queryFn: () => past ? pastProgress(cls, Number(term)) : classProgress({ section_id: cls.section_id, subject_id: cls.subject_id, grade }, Number(term)),
    enabled: ready,
  })
  return (
    <>
      <Cover subject={cls.subject} seed={cls.id} className="mb-4 flex rounded-xl p-2.5">
        <FabricLabel subject={cls.subject} className="!px-4 !py-2">
          <h1 className="text-2xl font-extrabold leading-tight">{name}</h1>
          <p>{subject}</p>
        </FabricLabel>
      </Cover>
      {closed && <p className="mb-3 rounded-xl bg-sunken p-3">{past ? `Class record of ${year}, a closed school year. It lists the learners who sent at least one answer.` : `This class is for ${year}, which is not open yet.`}</p>}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Tabs<TermTab> label="Term" value={term} onChange={(t) => set({ term: t })} tabs={[['1', 'Term 1'], ['2', 'Term 2'], ['3', 'Term 3']]} />
        <div className="flex flex-wrap gap-2">
          {teaches && <Link className={buttonClass('primary')} to={`/submissions?section=${cls.section_id}&subject=${cls.subject_id}`}>Check answers</Link>}
          <Button variant="secondary" disabled={!progress.data?.sheets.length} onClick={() => { if (progress.data) exportScores(progress.data, `${name}-${cls.subject?.short ?? ''}-${year}-Term${term}`) }}>Export CSV</Button>
        </div>
      </div>
      <QueryView query={progress}>
        {(data) => data.learners.length === 0 ? (
          <EmptyState title={past ? 'No answers were sent in this class.' : 'No learners have joined this section yet.'}>{!past && 'The adviser or administrator can share the class code.'}</EmptyState>
        ) : data.sheets.length === 0 ? (
          <EmptyState title={past ? `No answers in Term ${term}.` : `No published sheets for Term ${term} yet.`}>{!past && teaches && <Link className="link" to="/create/new">Make a LAS</Link>}</EmptyState>
        ) : <Grid data={data} />}
      </QueryView>
    </>
  )
}

function exportScores({ learners, sheets, work }: ClassProgress, name: string) {
  downloadCsv(`${name.replace(/[^\p{L}\p{N}]+/gu, '-')}.csv`, toCsv(
    ['Last name', 'First name', 'Sent', 'Late', ...sheets.map((s) => (s.week ? `W${s.week} ${s.title}` : s.title))],
    learners.map((l) => {
      const rows = sheets.map((s) => work.get(l.id + s.id))
      return [l.last_name, l.first_name, rows.filter(Boolean).length, rows.filter((r) => r?.is_late).length,
        ...rows.map((r) => (!r ? '' : r.status === 'submitted' ? 'Not checked' : (r.score ?? 'Reviewed')))]
    }),
  ))
}

/** Learners down the side, sheets across. Sent work fills the cell, so gaps show at a glance. */
function Grid({ data: { learners, sheets, work } }: { data: ClassProgress }) {
  return (
    <>
      <div className="overflow-x-auto rounded-2xl bg-surface" tabIndex={0} role="region" aria-label="Class progress">
        <table className="border-separate border-spacing-0 text-center">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 min-w-[9.5rem] bg-surface px-3 py-2 text-left align-bottom font-display sm:min-w-[14rem]">Learner</th>
              {sheets.map((s) => {
                const sent = learners.filter((l) => work.has(l.id + s.id)).length
                return (
                  <th key={s.id} scope="col" className="w-28 min-w-[7rem] p-2 text-left align-bottom">
                    <Link to={`/las/${s.id}`} title={s.title} className="line-clamp-3 text-sm font-semibold leading-tight hover:underline">{s.week !== null && `W${s.week}: `}{s.title}</Link>
                    <span className="block text-sm font-normal tabular-nums text-muted">{sent} of {learners.length}</span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {learners.map((l) => (
              <tr key={l.id} className="group">
                <th scope="row" className="sticky left-0 z-10 border-t border-line bg-surface px-3 py-1.5 text-left font-semibold group-hover:bg-sunken">{l.list_name || 'No name'}</th>
                {sheets.map((s) => {
                  const w = work.get(l.id + s.id)
                  return (
                    <td key={s.id} className="border-t border-line p-0.5 group-hover:bg-sunken">
                      {w ? (
                        <Link to={`/submissions?id=${w.id}`} aria-label={`${l.full_name}, ${s.title}: ${w.status === 'submitted' ? 'to check' : (w.score ?? 'reviewed')}${w.is_late ? ', late' : ''}`}
                          className={`grid h-11 place-items-center rounded-lg font-display font-bold tabular-nums hover:ring-2 hover:ring-field ${w.status === 'submitted' ? 'bg-warn-soft text-warn' : 'bg-ok-soft text-ok'}`}>
                          <span>{w.status === 'submitted' ? 'Check' : (w.score ?? 'Done')}{w.is_late && <span className="block text-xs font-semibold text-danger">Late</span>}</span>
                        </Link>
                      ) : <span className="text-muted" aria-label="Not sent">–</span>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted">Tap a cell to open the answer. A dash means nothing was sent.</p>
    </>
  )
}
