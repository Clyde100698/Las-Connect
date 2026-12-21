import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useFeedback } from '../../components/feedback'
import { Button, EmptyState, Field, FilterSelect, Modal, PageTitle, QueryView, Tabs } from '../../components/ui'
import { listYears, saveSection, schoolReport, yearSections, type SchoolReport } from '../../lib/api'
import { friendlyError } from '../../lib/errors'
import { gradeLabel, GRADES, yearOptions } from '../../lib/labels'
import { sectionName, showCode } from '../../lib/school'
import type { Grade, SchoolYear, Section } from '../../lib/types'
import { useFilters } from '../../lib/useFilters'
import { PrintCodes } from './ClassCode'
import { SubjectsTab } from './SubjectsTab'
import { YearsTab } from './YearsTab'

type Tab = 'sections' | 'subjects' | 'year'

export default function SchoolPage() {
  const { get, set } = useFilters()
  const tab: Tab = get('tab') === 'subjects' || get('tab') === 'year' ? (get('tab') as Tab) : 'sections'
  const years = useQuery({ queryKey: ['years'], queryFn: listYears })
  const current = years.data?.find((y) => y.status === 'current')
  return (
    <>
      <PageTitle title="School" intro={current ? `Current school year: ${current.name}` : '\u00a0'}>
        <Tabs<Tab> label="Show" value={tab} onChange={(t) => set({ tab: t === 'sections' ? '' : t, year: '' })} tabs={[['sections', 'Sections'], ['subjects', 'Subjects'], ['year', 'School years']]} />
      </PageTitle>
      {tab === 'subjects' ? <SubjectsTab /> : (
        <QueryView query={years}>
          {(list) => {
            const year = list.find((y) => y.name === get('year')) ?? current
            return tab === 'year' ? <YearsTab years={list} /> : year && <SectionsTab key={year.name} year={year} years={list} onYear={(v) => set({ year: v })} />
          }}
        </QueryView>
      )}
    </>
  )
}

function SectionsTab({ year, years, onYear }: { year: SchoolYear; years: SchoolYear[]; onYear: (year: string) => void }) {
  const query = useQuery({ queryKey: ['sections', 'year', year.name], queryFn: () => yearSections(year.name) })
  const report = useQuery({ queryKey: ['reports'], queryFn: schoolReport })
  const [adding, setAdding] = useState(false)
  const [printing, setPrinting] = useState(false)
  const stopPrinting = useCallback(() => setPrinting(false), [])
  const stats = new Map((report.data?.sections ?? []).map((s) => [s.id, s]))
  const closed = year.status === 'closed'
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        {years.length > 1 && <FilterSelect label="School year" value={year.status === 'current' ? '' : year.name} onChange={onYear} options={yearOptions(years)} />}
        {!closed && <Button onClick={() => setAdding(true)}>Add sections</Button>}
        {!closed && !!query.data?.length && <Button variant="secondary" onClick={() => setPrinting(true)}>Print all class codes</Button>}
      </div>
      {year.status === 'upcoming' && <p className="mb-4 rounded-xl bg-info-soft p-3 text-info">You are preparing {year.name}. Its class codes start working when you open it in <Link className="font-semibold underline" to="/school?tab=year">School years</Link>.</p>}
      {closed && <p className="mb-4 rounded-xl bg-sunken p-3">{year.name} is closed. Open a section to see its class records.</p>}
      <QueryView query={query}>
        {(sections) => sections.length === 0 ? (
          <EmptyState title="No sections yet.">{!closed && 'Add the sections of each grade. Their classes are created for you from the subject list.'}</EmptyState>
        ) : GRADES.filter((g) => sections.some((s) => s.grade === g)).map((g) => (
          <section key={g} className="mb-5">
            <h2 className="mb-2 text-lg">{gradeLabel(g)}</h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {sections.filter((s) => s.grade === g).map((s) => <SectionTile key={s.id} section={s} code={!closed} stats={stats.get(s.id)} />)}
            </ul>
          </section>
        ))}
      </QueryView>
      {adding && <AddSections year={year.name} onClose={() => setAdding(false)} />}
      {printing && query.data && <PrintCodes sections={query.data} onDone={stopPrinting} />}
    </>
  )
}

function SectionTile({ section, code, stats }: { section: Section; code: boolean; stats?: SchoolReport['sections'][number] }) {
  return (
    <li className="group relative rounded-xl bg-surface px-4 py-3 hover:bg-brand-soft">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-lg font-bold"><Link to={`/school/sections/${section.id}`} viewTransition className="after:absolute after:inset-0">{sectionName(section)}</Link></h3>
        {code && <span className="font-display font-bold tracking-wider text-muted">{showCode(section.join_code)}</span>}
      </div>
      <p className="text-sm tabular-nums text-muted">{stats ? `${stats.learners} ${stats.learners === 1 ? 'learner' : 'learners'}` : ' '}</p>
    </li>
  )
}

function AddSections({ year, onClose }: { year: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { toast } = useFeedback()
  const [grade, setGrade] = useState('')
  const [names, setNames] = useState('')
  const [errors, setErrors] = useState<{ grade?: string; names?: string }>({})
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const list = [...new Set(names.split('\n').map((n) => n.trim()).filter(Boolean))]
    const found = {
      grade: grade ? undefined : 'Choose a grade.',
      names: list.length === 0 ? 'Write at least one section name.' : list.some((n) => n.length > 60) ? 'Section names can have up to 60 characters.' : undefined,
    }
    setErrors(found)
    if (found.grade || found.names) return
    setBusy(true)
    const left = [...list]
    try {
      for (const name of list) {
        await saveSection(null, { name, grade: Number(grade) as Grade, school_year: year, adviser_id: null })
        left.shift()
      }
      toast(list.length === 1 ? 'Section added' : `${list.length} sections added`)
      onClose()
    } catch (err) {
      // Keep what was not saved, so pressing Add again continues from there.
      setNames(left.join('\n'))
      const duplicate = (err as { code?: string }).code === '23505'
      setErrors({ names: duplicate ? `${gradeLabel(Number(grade))} already has a section named "${left[0]}". Remove that line and try again.` : friendlyError(err) })
      setBusy(false)
    }
    await queryClient.invalidateQueries({ predicate: (q) => ['sections', 'reports'].includes(String(q.queryKey[0])) })
  }
  return (
    <Modal title="Add sections" onClose={onClose}>
      <form onSubmit={(e) => void save(e)} noValidate className="space-y-4">
        <Field label="Grade" error={errors.grade}>
          {(p) => (
            <select {...p} className="control" value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="">Choose a grade</option>
              {GRADES.map((g) => <option key={g} value={g}>{gradeLabel(g)}</option>)}
            </select>
          )}
        </Field>
        <Field label="Section names" hint="One name on each line, to add many at once." error={errors.names}>
          {(p) => <textarea {...p} className="control" rows={6} value={names} onChange={(e) => setNames(e.target.value)} />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>Add</Button>
        </div>
      </form>
    </Modal>
  )
}
