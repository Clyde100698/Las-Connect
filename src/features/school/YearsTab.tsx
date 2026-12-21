import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useFeedback } from '../../components/feedback'
import { Badge, Button, buttonClass, Card, Field, Modal } from '../../components/ui'
import { addSchoolYear, deleteSchoolYear, listTerms, openSchoolYear, yearSections } from '../../lib/api'
import { daysUntil, formatDay } from '../../lib/dates'
import { friendlyError } from '../../lib/errors'
import { YEAR_STATUS } from '../../lib/labels'
import { nextSchoolYear } from '../../lib/school'
import type { SchoolYear } from '../../lib/types'
import { TermDates } from './TermDates'

/** Every school year, the newest first. The next one can be prepared while this one is still running. */
export function YearsTab({ years }: { years: SchoolYear[] }) {
  const [adding, setAdding] = useState(false)
  const current = years.find((y) => y.status === 'current')
  return (
    <>
      <p className="mb-3 max-w-prose">Add the next school year any time and prepare it quietly. Nothing changes for learners until you open it.</p>
      <Button className="mb-4" onClick={() => setAdding(true)}>Add school year</Button>
      <ul className="max-w-3xl space-y-3">{years.map((y) => <YearCard key={y.name} year={y} current={current?.name ?? ''} />)}</ul>
      {adding && current && <AddYear years={years} current={current.name} onClose={() => setAdding(false)} />}
    </>
  )
}

function YearCard({ year, current }: { year: SchoolYear; current: string }) {
  const queryClient = useQueryClient()
  const { confirm, toast } = useFeedback()
  const [busy, setBusy] = useState(false)
  const sections = useQuery({ queryKey: ['sections', 'year', year.name], queryFn: () => yearSections(year.name) })
  const terms = useQuery({ queryKey: ['terms'], queryFn: listTerms, staleTime: 600_000 })
  const starts = terms.data?.find((t) => t.school_year === year.name && t.term === 1)?.starts_on
  const n = sections.data?.length

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true)
    try {
      await work()
      toast(done)
      await queryClient.invalidateQueries()
    } catch (e) {
      toast(friendlyError(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const open = async () => {
    const early = starts && daysUntil(starts) > 14 ? `Term 1 only starts on ${formatDay(starts)}. ` : ''
    const empty = n === 0 ? `${year.name} has no sections yet. ` : ''
    if (await confirm({
      title: `Open ${year.name} now?`,
      body: `${early}${empty}This closes ${current} and takes every learner out of their section. They join again with their new class code. It cannot be undone.`,
      confirm: `Open ${year.name}`, danger: true,
    })) await run(() => openSchoolYear(year.name), `School year ${year.name} is now open`)
  }
  const remove = async () => {
    if (await confirm({ title: `Delete ${year.name}?`, body: 'This removes the sections, class codes and term dates you prepared for it. The current school year is not affected.', confirm: 'Delete', danger: true })) {
      await run(() => deleteSchoolYear(year.name), `${year.name} deleted`)
    }
  }
  return (
    <Card as="li">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="whitespace-nowrap text-xl">{year.name}</h2>
        <Badge {...YEAR_STATUS[year.status]} />
        <span className="text-muted">{n !== undefined && `${n} ${n === 1 ? 'section' : 'sections'}`}</span>
      </div>
      {year.status !== 'closed' && <TermDates year={year.name} />}
      {year.status === 'upcoming' && (
        <div className="mt-2 border-t border-line pt-3">
          <h3 className="text-base">When classes start</h3>
          <ul className="mt-1 list-disc text-sm pl-6">
            <li>Finish checking the answers of {current} first.</li>
            <li>Learners join their new section with its new code. Nobody is promoted automatically.</li>
            <li>Published LAS stay published, without their old due dates.</li>
            <li>Answers, scores and class records of {current} are kept.</li>
          </ul>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {year.status === 'upcoming' && <Button busy={busy} onClick={() => void open()}>Open {year.name}</Button>}
        <Link className={buttonClass('secondary')} to={year.status === 'current' ? '/school' : `/school?year=${year.name}`}>View sections<span className="sr-only"> of {year.name}</span></Link>
        {year.status === 'upcoming' && <Button variant="quiet" disabled={busy} onClick={() => void remove()}>Delete {year.name}</Button>}
      </div>
    </Card>
  )
}

function AddYear({ years, current, onClose }: { years: SchoolYear[]; current: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { toast } = useFeedback()
  const next = nextSchoolYear(current)
  const options = [next, nextSchoolYear(next), nextSchoolYear(nextSchoolYear(next))].filter((name) => !years.some((y) => y.name === name))
  const [name, setName] = useState(options[0] ?? '')
  const [copy, setCopy] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!name) return
    setBusy(true)
    try {
      await addSchoolYear(name, copy)
      toast(`${name} added`)
      onClose()
      await queryClient.invalidateQueries({ predicate: (q) => ['years', 'sections', 'terms'].includes(String(q.queryKey[0])) })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }
  return (
    <Modal title="Add school year" onClose={onClose}>
      <form onSubmit={(e) => void save(e)} noValidate className="space-y-4">
        <Field label="School year" error={error}>
          {(p) => <select {...p} className="control" value={name} onChange={(e) => setName(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select>}
        </Field>
        <label className="flex cursor-pointer gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[rgb(var(--brand))]" checked={copy} onChange={(e) => setCopy(e.target.checked)} />
          <span><span className="font-semibold">Copy the sections and teachers of {current}</span><span className="block text-sm text-muted">Each section gets a new class code. You can change everything afterwards.</span></span>
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy} disabled={!name}>Add</Button>
        </div>
      </form>
    </Modal>
  )
}
