import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useFeedback } from '../../components/feedback'
import { Button, Field, Modal } from '../../components/ui'
import { createTeacher } from '../../lib/api'
import { friendlyError } from '../../lib/errors'
import type { NewTeacher } from '../../lib/types'

/** Easy to read aloud or type: no 0/O, 1/l/I. */
export function tempPassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  const s = Array.from(bytes, (b) => letters[b % letters.length]).join('')
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`
}

const EMPTY = { last_name: '', first_name: '', email: '' }

export function AddTeacher() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Add teacher</Button>
      {open && <AddForm onClose={() => setOpen(false)} />}
    </>
  )
}

function AddForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ ...EMPTY, password: tempPassword() })
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [made, setMade] = useState<(NewTeacher & { password: string; confirm: boolean }) | null>(null)
  const set = (change: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...change }))
    setError('')
  }
  const clean = { last_name: form.last_name.trim(), first_name: form.first_name.trim(), email: form.email.trim().toLowerCase() }
  const emailOk = /^\S+@\S+\.\S+$/.test(clean.email)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (busy || !clean.last_name || !clean.first_name || !emailOk || form.password.length < 8) return
    setBusy(true)
    try {
      const ready = await createTeacher(clean, form.password)
      setMade({ ...clean, password: form.password, confirm: !ready })
      void queryClient.invalidateQueries({ predicate: (q) => ['users', 'reports'].includes(String(q.queryKey[0])) })
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }
  const another = () => {
    setForm({ ...EMPTY, password: tempPassword() })
    setTried(false)
    setMade(null)
  }
  if (made) return <Created teacher={made} onClose={onClose} onAnother={another} />
  return (
    <Modal title="Add teacher" onClose={onClose}>
      <form onSubmit={(e) => void save(e)} noValidate className="space-y-3">
        <Field label="Last name" error={tried && !clean.last_name ? 'Enter a last name.' : undefined}>
          {(p) => <input {...p} className="control" autoComplete="off" maxLength={50} value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} />}
        </Field>
        <Field label="First name" error={tried && !clean.first_name ? 'Enter a first name.' : undefined}>
          {(p) => <input {...p} className="control" autoComplete="off" maxLength={50} value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} />}
        </Field>
        <Field label="Email" error={tried && !emailOk ? 'Enter an email address.' : undefined}>
          {(p) => <input {...p} className="control" type="email" autoComplete="off" maxLength={254} value={form.email} onChange={(e) => set({ email: e.target.value })} />}
        </Field>
        <Field label="Temporary password" hint="The teacher changes it at the first sign-in." error={tried && form.password.length < 8 ? 'Use at least 8 characters.' : undefined}>
          {(p) => <input {...p} className="control font-mono" autoComplete="off" spellCheck={false} maxLength={72} value={form.password} onChange={(e) => set({ password: e.target.value })} />}
        </Field>
        {error && <p role="alert" className="font-medium text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>Create account</Button>
        </div>
      </form>
    </Modal>
  )
}

/** What to give the teacher. The text is on screen too, in case copying is blocked. */
function Created({ teacher, onClose, onAnother }: { teacher: NewTeacher & { password: string; confirm: boolean }; onClose: () => void; onAnother: () => void }) {
  const { toast } = useFeedback()
  const message = `Hello ${teacher.first_name}! Your LAS CONNECT teacher account is ready.
Open: ${window.location.origin}
Email: ${teacher.email}
Temporary password: ${teacher.password}
${teacher.confirm ? 'First click the link in the email from LAS CONNECT. ' : ''}After signing in, you will choose your own password.`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      toast('Message copied')
    } catch {
      toast('Could not copy. Select the text and copy it.', 'error')
    }
  }
  return (
    <Modal title="Account created" onClose={onClose}>
      <p className="mb-3" role="status">Give this to {teacher.first_name} {teacher.last_name} privately. This password is not shown again.</p>
      <p className="whitespace-pre-wrap break-words rounded-xl bg-sunken p-3">{message}</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="quiet" onClick={onAnother}>Add another</Button>
        <Button variant="secondary" onClick={onClose}>Done</Button>
        <Button onClick={() => void copy()}>Copy message</Button>
      </div>
    </Modal>
  )
}
