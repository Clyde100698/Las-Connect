import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useFeedback } from '../../components/feedback'
import { Button, buttonClass, Field } from '../../components/ui'
import { draftsDb } from '../../lib/offlineDb'
import { isAllowedVideoUrl, MAX_ANSWER, validateWork, type WorkErrors } from '../../lib/validators'
import { useSync } from '../offline/SyncProvider'

interface Work { answer: string; video: string }

interface Props {
  las: { id: string; title: string }
  /** The last work that was sent or queued. */
  base?: Work
  /** Typing that was not sent yet. */
  draft?: Work | null
  /** Where to keep typing on this device. Without it nothing is autosaved. */
  draftKey?: string
  /** The server already has work for this LAS. */
  sent?: boolean
  onDone?: () => void
}

const EMPTY: Work = { answer: '', video: '' }

export function SubmitForm({ las, base = EMPTY, draft, draftKey, sent = false, onDone }: Props) {
  const { submit } = useSync()
  const { toast } = useFeedback()
  const queryClient = useQueryClient()
  const [{ answer, video }, setWork] = useState<Work>(() => {
    const from = draft ?? base
    return { answer: from.answer, video: from.video }
  })
  const [errors, setErrors] = useState<WorkErrors>({})
  const [busy, setBusy] = useState(false)
  const [kept, setKept] = useState(!!draft)
  const link = video.trim()

  const change = (part: Partial<Work>) => {
    const next = { answer, video, ...part }
    setWork(next)
    setErrors({})
    if (!draftKey) return
    const same = next.answer === base.answer && next.video === base.video
    const keep = same ? null : { key: draftKey, ...next, savedAt: new Date().toISOString() }
    // The cached copy follows the typing, so a form that is drawn again never shows older text.
    queryClient.setQueryData(['draft', draftKey], keep)
    void (keep ? draftsDb.put(keep) : draftsDb.remove(draftKey))
      .then(() => setKept(!same)).catch(() => setKept(false))
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const found = validateWork(answer, video)
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    if (draftKey) queryClient.setQueryData(['draft', draftKey], null)
    try {
      await submit({ lasId: las.id, lasTitle: las.title, answer, video })
      if (draftKey) await draftsDb.remove(draftKey)
      setKept(false)
      toast(navigator.onLine ? 'Sending your work' : 'Saved on this device. It will be sent when you are online.')
      onDone?.()
    } catch {
      setErrors({ form: 'Could not save your work on this device. Free some space and try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void save(e)} noValidate className="space-y-5">
      <Field label="Your answer" optional error={errors.answer}
        hint={<span className="flex flex-wrap justify-between gap-x-4">
          <span className={answer.trim().length > MAX_ANSWER ? 'font-semibold text-danger' : ''}>{answer.trim().length} / {MAX_ANSWER} characters</span>
          <span aria-live="polite">{kept && 'Draft kept on this device'}</span>
        </span>}>
        {(p) => <textarea {...p} className="control" rows={8} value={answer} onChange={(e) => change({ answer: e.target.value })} />}
      </Field>
      <Field label="Video link" optional error={errors.video}
        hint="Upload your video to YouTube (set to Unlisted), Google Drive (set to 'Anyone with the link can view'), Facebook or TikTok, then paste the link here. Do not upload the video here.">
        {(p) => <input {...p} className="control" type="url" inputMode="url" autoComplete="off" placeholder="https://" value={video} onChange={(e) => change({ video: e.target.value })} />}
      </Field>
      {errors.form && <p role="alert" className="font-semibold text-danger">{errors.form}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="sun" busy={busy} className="flex-1">{sent ? 'Update Submission' : 'Submit Work'}</Button>
        {isAllowedVideoUrl(link) && <a className={buttonClass('secondary')} href={link} target="_blank" rel="noopener noreferrer">Test link</a>}
      </div>
    </form>
  )
}
