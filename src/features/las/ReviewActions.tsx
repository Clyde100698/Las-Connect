import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFeedback } from '../../components/feedback'
import { Button, Field, Modal } from '../../components/ui'
import { updateLas } from '../../lib/api'
import { friendlyError } from '../../lib/errors'
import type { Las, LasSummary } from '../../lib/types'
import { useUser } from '../auth/AuthProvider'
import { useHeadedSubjects } from '../auth/useIsHead'

/** Decisions on a LAS by an administrator or the head of its subject: publish or return when pending, archive when published. */
export function ReviewActions({ las }: { las: LasSummary }) {
  const user = useUser()
  const headed = useHeadedSubjects()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast, confirm } = useFeedback()
  const [busy, setBusy] = useState(false)
  const [returning, setReturning] = useState(false)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string>()

  // A head never decides on their own LAS. The database enforces this too.
  const allowed = user.role === 'admin' || (headed.includes(las.subject_id) && las.author_id !== user.id)
  if (!allowed || (las.status !== 'pending' && las.status !== 'published')) return null

  const apply = async (change: Partial<Las>, done: string) => {
    setBusy(true)
    try {
      await updateLas(las, change)
      toast(done)
      await queryClient.invalidateQueries()
      navigate(las.status === 'pending' ? '/review' : '/review?tab=published')
    } catch (e) {
      toast(friendlyError(e), 'error')
      setBusy(false)
    }
  }
  const reviewed = () => ({ reviewed_by: user.id, reviewed_at: new Date().toISOString() })

  const approve = async () => {
    if (await confirm({ title: 'Approve and publish?', body: `Learners will see "${las.title}" right away.`, confirm: 'Approve & Publish' })) {
      await apply({ status: 'published', comment: null, ...reviewed() }, 'Published')
    }
  }
  const archive = async () => {
    if (await confirm({ title: 'Archive this LAS?', body: `Learners will no longer see "${las.title}". An archived LAS cannot be published again.`, confirm: 'Archive', danger: true })) {
      await apply({ status: 'archived' }, 'Archived')
    }
  }
  const sendBack = async (e: FormEvent) => {
    e.preventDefault()
    const text = comment.trim()
    if (text.length < 5) {
      setError('Write a comment of at least 5 characters so the teacher knows what to fix.')
      return
    }
    setReturning(false)
    await apply({ status: 'returned', comment: text, ...reviewed() }, 'Returned to the teacher')
  }

  if (las.status === 'published') return <Button variant="danger" busy={busy} onClick={() => void archive()}>Archive</Button>
  return (
    <>
      <Button busy={busy} onClick={() => void approve()}>Approve & Publish</Button>
      <Button variant="secondary" disabled={busy} onClick={() => setReturning(true)}>Return</Button>
      {returning && (
        <Modal title="Return to the teacher?" onClose={() => setReturning(false)}>
          <form onSubmit={(e) => void sendBack(e)} noValidate>
            <Field label="What needs to change?" error={error}>
              {(p) => <textarea {...p} className="control" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} />}
            </Field>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setReturning(false)}>Cancel</Button>
              <Button type="submit">Return</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
