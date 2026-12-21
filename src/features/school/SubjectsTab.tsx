import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Cover, FabricLabel } from '../../components/Cloth'
import { useFeedback } from '../../components/feedback'
import { Badge, Button, Checkbox, Field, Modal, QueryView } from '../../components/ui'
import { addSubjectToSections, listStaff, saveSubject, type StaffName } from '../../lib/api'
import { friendlyError } from '../../lib/errors'
import { gradeLabel, GRADES } from '../../lib/labels'
import type { Subject } from '../../lib/types'
import { useSubjects } from '../../lib/useSubjects'
import { DYES, weave } from '../../lib/weave'

export function SubjectsTab() {
  const { query } = useSubjects()
  const staff = useQuery({ queryKey: ['users', 'staff'], queryFn: listStaff })
  const [editing, setEditing] = useState<Subject | 'new' | null>(null)
  const nameOf = (id: string | null) => staff.data?.find((p) => p.id === id)?.full_name
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => setEditing('new')}>Add a subject</Button>
        <p className="max-w-prose text-muted">A subject head approves the LAS of other teachers in that subject. Without a head, approvals come to you.</p>
      </div>
      <QueryView query={query}>
        {(list) => (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((s) => (
              <li key={s.id} className="group relative overflow-hidden rounded-xl bg-surface">
                <Cover subject={s} seed={s.id} className="p-2"><FabricLabel subject={s} className="w-fit"><h2 className="text-base leading-tight">{s.name}</h2></FabricLabel></Cover>
                <div className="flex flex-wrap items-center gap-x-3 px-3 py-1">
                  <p className="text-sm">{s.grades.length === 1 ? 'Grade' : 'Grades'} {[...s.grades].sort((a, b) => a - b).join(', ')} {!s.active && <Badge label="Hidden" tone="neutral" />}</p>
                  <p className="flex-1 text-sm text-muted">Head: {s.head_id ? (nameOf(s.head_id) ?? 'Assigned') : 'none yet'}</p>
                  <button type="button" onClick={() => setEditing(s)} className="link min-h-[2.75rem] after:absolute after:inset-0" aria-label={`Edit ${s.name}`}>Edit</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
      {editing && <SubjectForm subject={editing === 'new' ? null : editing} staff={staff.data ?? []} onClose={() => setEditing(null)} />}
    </>
  )
}

function SubjectForm({ subject, staff, onClose }: { subject: Subject | null; staff: StaffName[]; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { toast } = useFeedback()
  const [form, setForm] = useState<Omit<Subject, 'id'>>(() => subject
    ? { name: subject.name, short: subject.short, color: subject.color, grades: subject.grades, head_id: subject.head_id, active: subject.active }
    : { name: '', short: '', color: 'forest', grades: [], head_id: null, active: true })
  const [everywhere, setEverywhere] = useState(!subject)
  const [errors, setErrors] = useState<{ name?: string; short?: string; grades?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const input = { ...form, name: form.name.trim(), short: form.short.trim() }
    const found = {
      name: input.name.length < 2 || input.name.length > 80 ? 'Name must be 2 to 80 characters.' : undefined,
      short: !input.short || input.short.length > 14 ? 'Short name must be 1 to 14 characters.' : undefined,
      grades: input.grades.length === 0 ? 'Choose at least one grade.' : undefined,
    }
    setErrors(found)
    if (found.name || found.short || found.grades) return
    setBusy(true)
    try {
      const saved = await saveSubject(subject?.id ?? null, input)
      if (everywhere && saved.active) await addSubjectToSections(saved.id)
      toast(`Saved ${saved.name}`)
      onClose()
      await queryClient.invalidateQueries()
    } catch (err) {
      setErrors({ form: (err as { code?: string }).code === '23505' ? 'Another subject already has this name.' : friendlyError(err) })
      setBusy(false)
    }
  }
  return (
    <Modal wide title={subject ? 'Edit subject' : 'Add a subject'} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
          <Field label="Name" error={errors.name}>{(p) => <input {...p} className="control" value={form.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
          <Field label="Short name" error={errors.short}>{(p) => <input {...p} className="control" maxLength={14} value={form.short} onChange={(e) => set({ short: e.target.value })} />}</Field>
        </div>
        <fieldset>
          <legend className="mb-1 font-semibold">Grades</legend>
          <div className="flex flex-wrap gap-x-5">
            {GRADES.map((g) => <Checkbox key={g} label={gradeLabel(g)} checked={form.grades.includes(g)} onChange={(on) => set({ grades: on ? [...form.grades, g].sort((a, b) => a - b) : form.grades.filter((x) => x !== g) })} />)}
          </div>
          {errors.grades && <p role="alert" className="text-sm font-medium text-danger">{errors.grades}</p>}
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-semibold">Cloth</legend>
          <div className="grid grid-cols-6 gap-2">
            {Object.entries(DYES).map(([color, dye]) => (
              <label key={color} className="relative block cursor-pointer">
                <input type="radio" name="color" className="peer sr-only" checked={form.color === color} onChange={() => set({ color })} aria-label={color} />
                <span className="grid h-11 place-items-center rounded-xl text-white ring-gold ring-offset-2 ring-offset-surface peer-checked:ring-4 peer-focus-visible:outline peer-focus-visible:outline-4 peer-focus-visible:outline-ink"
                  style={{ backgroundColor: dye.base, backgroundImage: weave(color, 'pick'), backgroundSize: '90px' }} />
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Subject head" optional>
          {(p) => (
            <select {...p} className="control" value={form.head_id ?? ''} onChange={(e) => set({ head_id: e.target.value || null })}>
              <option value="">No head yet</option>
              {staff.map((t) => <option key={t.id} value={t.id}>{t.list_name || t.email}</option>)}
            </select>
          )}
        </Field>
        <div>
          <Checkbox label="Open a class in every section of these grades" checked={everywhere} onChange={setEverywhere} />
          <Checkbox label="In use this school year" checked={form.active} onChange={(active) => set({ active })} />
        </div>
        {errors.form && <p role="alert" className="font-semibold text-danger">{errors.form}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  )
}
