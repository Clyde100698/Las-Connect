import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SubjectName } from '../../components/Cloth'
import { useFeedback } from '../../components/feedback'
import { Button, Card, EmptyState, Field, LoadMore, Modal, PageTitle, QueryView, Section as Block } from '../../components/ui'
import { addClass, getSection, listProfiles, listStaff, removeClass, renewJoinCode, saveSection, sectionClasses, setClassTeacher, type StaffName } from '../../lib/api'
import { friendlyError } from '../../lib/errors'
import { sectionName } from '../../lib/school'
import type { ClassRow, Section } from '../../lib/types'
import { usePaged } from '../../lib/usePaged'
import { useSchoolYear } from '../../lib/useSchoolYear'
import { useSubjects } from '../../lib/useSubjects'
import { ClassCode, PrintCodes } from './ClassCode'

export default function SectionPage() {
  const { id = '' } = useParams()
  const query = useQuery({ queryKey: ['sections', id], queryFn: () => getSection(id) })
  return <QueryView query={query}>{(s) => (s ? <View section={s} /> : <EmptyState title="This section was not found."><Link className="link" to="/school">Back to School</Link></EmptyState>)}</QueryView>
}

function View({ section }: { section: Section }) {
  const queryClient = useQueryClient()
  const { confirm, toast } = useFeedback()
  const staff = useQuery({ queryKey: ['users', 'staff'], queryFn: listStaff })
  const learners = usePaged(['users', 'section', section.id], (page) => listProfiles({ section: section.id, role: 'learner' }, page))
  const { years } = useSchoolYear()
  const upcoming = years.find((y) => y.name === section.school_year)?.status === 'upcoming'
  const closed = !section.active && years.length > 0 && !upcoming
  const [editing, setEditing] = useState(false)
  const [printing, setPrinting] = useState(false)
  const stopPrinting = useCallback(() => setPrinting(false), [])
  const adviser = staff.data?.find((p) => p.id === section.adviser_id)

  const renew = async () => {
    if (!(await confirm({ title: 'Make a new class code?', body: 'The old code and QR stop working. Learners already in the section stay.', confirm: 'New code' }))) return
    try {
      await renewJoinCode(section.id)
      toast('New class code ready')
      await queryClient.invalidateQueries({ queryKey: ['sections'] })
    } catch (e) {
      toast(friendlyError(e), 'error')
    }
  }
  return (
    <>
      <Link className="link inline-flex min-h-[2.75rem] items-center" to={section.active ? '/school' : `/school?year=${section.school_year}`}>All sections</Link>
      <PageTitle title={sectionName(section)} intro={`School year ${section.school_year}. ${adviser ? `Adviser: ${adviser.full_name || adviser.email}` : 'No adviser yet'}.`}>
        {!closed && <Button variant="secondary" onClick={() => setEditing(true)}>Edit section</Button>}
      </PageTitle>
      {!closed ? (
        <>
          {upcoming && <p className="mb-3 rounded-xl bg-info-soft p-3 text-info">This code starts working when {section.school_year} opens.</p>}
          <ClassCode section={section} onPrint={() => setPrinting(true)} />
          <Button variant="quiet" onClick={() => void renew()}>Make a new code</Button>
        </>
      ) : <p className="rounded-xl bg-sunken p-3 font-semibold">This section belongs to a closed school year.</p>}

      <Classes locked={closed} section={section} staff={staff.data ?? []} />

      <Block title="Learners">
        <QueryView query={learners}>
          {(list) => list.length === 0 ? <EmptyState title="No learners yet.">{closed ? 'They moved on when this school year closed. Their work is in the class records above.' : 'They join with the class code above.'}</EmptyState> : (
            <>
              <Card><ul className="gap-x-8 sm:columns-2 lg:columns-3">{list.map((p) => <li key={p.id} className="break-inside-avoid py-0.5">{p.list_name || p.email}{!p.active && <span className="text-muted"> (inactive)</span>}</li>)}</ul></Card>
              <LoadMore query={learners} />
              <p className="mt-3"><Link className="link" to={`/users?role=learner&section=${section.id}`}>Move or deactivate learners in Users</Link></p>
            </>
          )}
        </QueryView>
      </Block>
      {editing && <EditSection section={section} staff={staff.data ?? []} onClose={() => setEditing(false)} />}
      {printing && <PrintCodes sections={[section]} onDone={stopPrinting} />}
    </>
  )
}

type Staff = StaffName[]

function Classes({ section, staff, locked }: { section: Section; staff: Staff; locked: boolean }) {
  const queryClient = useQueryClient()
  const { confirm, toast } = useFeedback()
  const { subjects } = useSubjects()
  const classes = useQuery({ queryKey: ['section-classes', section.id], queryFn: () => sectionClasses(section.id) })
  const [busy, setBusy] = useState(false)
  const nameOf = (c: ClassRow) => subjects.find((s) => s.id === c.subject_id)?.name ?? 'Subject'

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true)
    try {
      await work()
      toast(done)
      await queryClient.invalidateQueries({ predicate: (q) => ['section-classes', 'reports'].includes(String(q.queryKey[0])) })
    } catch (e) {
      toast(friendlyError(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const remove = async (c: ClassRow) => {
    if (await confirm({ title: `Remove ${nameOf(c)}?`, body: `Learners of ${sectionName(section)} will no longer see ${nameOf(c)} lessons. Answers already sent are kept.`, confirm: 'Remove', danger: true })) {
      await run(() => removeClass(c.id), `${nameOf(c)} removed`)
    }
  }
  return (
    <Block title="Classes and teachers">
      <QueryView query={classes}>
        {(list) => {
          const missing = subjects.filter((s) => s.active && !list.some((c) => c.subject_id === s.id))
          return (
            <>
              {list.length === 0 ? <EmptyState title="This section has no classes yet.">Add subjects below.</EmptyState> : (
                <ul className="overflow-hidden rounded-xl bg-surface">
                  {[...list].sort((a, b) => nameOf(a).localeCompare(nameOf(b))).map((c) => {
                    const subject = subjects.find((s) => s.id === c.subject_id) ?? null
                    return (
                      <li key={c.id} className="grid items-center gap-x-3 gap-y-1 border-b border-line px-4 py-1.5 last:border-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)_auto]">
                        <Link to={`/classes/${c.id}`} className="font-semibold hover:underline"><SubjectName subject={subject} full /></Link>
                        <select className="control" aria-label={`Teacher of ${nameOf(c)}`} disabled={busy || locked} value={c.teacher_id ?? ''}
                          onChange={(e) => void run(() => setClassTeacher(c.id, e.target.value || null), `${nameOf(c)} teacher saved`)}>
                          <option value="">No teacher yet</option>
                          {staff.map((t) => <option key={t.id} value={t.id}>{t.list_name || t.email}</option>)}
                        </select>
                        {!locked && <Button variant="quiet" disabled={busy} aria-label={`Remove ${nameOf(c)}`} onClick={() => void remove(c)}>Remove</Button>}
                      </li>
                    )
                  })}
                </ul>
              )}
              {!locked && missing.length > 0 && (
                <label className="mt-4 block max-w-sm">
                  <span className="mb-1 block text-sm font-medium text-muted">Add another subject</span>
                  <select className="control" disabled={busy} value="" onChange={(e) => void run(() => addClass(section.id, e.target.value), 'Subject added')}>
                    <option value="">Choose a subject</option>
                    {missing.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
              )}
            </>
          )
        }}
      </QueryView>
    </Block>
  )
}

function EditSection({ section, staff, onClose }: { section: Section; staff: Staff; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { toast } = useFeedback()
  const [name, setName] = useState(section.name)
  const [adviser, setAdviser] = useState(section.adviser_id ?? '')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || name.trim().length > 60) return setError('Section name must be 1 to 60 characters.')
    setBusy(true)
    try {
      await saveSection(section.id, { name: name.trim(), grade: section.grade, school_year: section.school_year, adviser_id: adviser || null })
      toast('Section saved')
      onClose()
      await queryClient.invalidateQueries({ predicate: (q) => ['sections', 'reports'].includes(String(q.queryKey[0])) })
    } catch (err) {
      setError((err as { code?: string }).code === '23505' ? 'This grade already has a section with that name.' : friendlyError(err))
      setBusy(false)
    }
  }
  return (
    <Modal title="Edit section" onClose={onClose}>
      <form onSubmit={(e) => void save(e)} noValidate className="space-y-4">
        <Field label="Section name" error={error}>{(p) => <input {...p} className="control" value={name} onChange={(e) => { setName(e.target.value); setError(undefined) }} />}</Field>
        <Field label="Adviser" optional hint="The adviser sees the learners of the section and its class code.">
          {(p) => (
            <select {...p} className="control" value={adviser} onChange={(e) => setAdviser(e.target.value)}>
              <option value="">No adviser yet</option>
              {staff.map((t) => <option key={t.id} value={t.id}>{t.list_name || t.email}</option>)}
            </select>
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  )
}
