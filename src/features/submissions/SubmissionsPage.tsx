import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { SubjectName } from '../../components/Cloth'
import { useFeedback } from '../../components/feedback'
import { Icon } from '../../components/Icon'
import { Badge, Button, Checkbox, EmptyState, Field, FilterSelect, LoadMore, MoreFilters, PageTitle, QueryView, SkeletonList, Tabs } from '../../components/ui'
import { allSubmissions, getSubmission, gradeSubmission, listSections, listSubmissions, reopenSubmission, type SubmissionFilter } from '../../lib/api'
import { downloadCsv, toCsv } from '../../lib/csv'
import { formatDateTime } from '../../lib/dates'
import { friendlyError } from '../../lib/errors'
import { gradeLabel, GRADES, SUBMISSION_STATUS } from '../../lib/labels'
import { sectionName } from '../../lib/school'
import type { Grade, SubmissionRow } from '../../lib/types'
import { useFilters } from '../../lib/useFilters'
import { usePaged } from '../../lib/usePaged'
import { useSubjects } from '../../lib/useSubjects'
import { isAllowedVideoUrl, videoHost } from '../../lib/validators'
import { useUser } from '../auth/AuthProvider'
import { ScoreAndFeedback, VideoLink, WorkBadges } from './WorkBits'

type Status = 'submitted' | 'reviewed' | 'all'
const ANY = ['', 'All'] as const

/** The checking desk: a list of answers on one side, the open answer and its score on the other. */
export default function SubmissionsPage() {
  const { toast } = useFeedback()
  const { subjects } = useSubjects()
  const sections = useQuery({ queryKey: ['sections'], queryFn: listSections })
  const [exporting, setExporting] = useState(false)
  const { get, set } = useFilters()
  const status: Status = get('status') === 'reviewed' || get('status') === 'all' ? (get('status') as Status) : 'submitted'
  const openId = get('id')

  const filter: SubmissionFilter = {
    sectionId: get('section') || undefined,
    subjectId: get('subject') || undefined,
    grade: (Number(get('grade')) || undefined) as Grade | undefined,
    status: status === 'all' ? undefined : status,
    lateOnly: get('late') === '1' || undefined,
  }
  const query = usePaged(['submissions', 'staff', filter], (page) => listSubmissions(filter, page))
  const rows = query.data ?? []
  const index = rows.findIndex((r) => r.id === openId)
  // An answer opened from the class grid may not be in the list on screen.
  const single = useQuery({ queryKey: ['submissions', 'one', openId], queryFn: () => getSubmission(openId), enabled: !!openId && index < 0 })
  const open = index >= 0 ? rows[index] : single.data
  const show = (id: string) => set({ id })

  const exportCsv = async () => {
    setExporting(true)
    try {
      const all = await allSubmissions(filter)
      downloadCsv('las-connect-answers.csv', toCsv(
        ['Last name', 'First name', 'Grade', 'Section', 'Subject', 'LAS title', 'Submitted at (Asia/Manila)', 'Late', 'Status', 'Score', 'Feedback', 'Video link'],
        all.map((s) => [
          s.learner?.last_name, s.learner?.first_name, gradeLabel(s.grade), s.section?.name, s.subject?.name, s.las?.title, formatDateTime(s.submitted_at),
          s.is_late ? 'yes' : 'no', SUBMISSION_STATUS[s.status].label, s.score, s.feedback, s.video_url,
        ]),
      ))
    } catch (e) {
      toast(friendlyError(e), 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <div className={openId ? 'max-lg:hidden' : ''}>
        <PageTitle title="Answers">
          <Button variant="secondary" busy={exporting} disabled={!rows.length} onClick={() => void exportCsv()}>Export CSV</Button>
        </PageTitle>
        <div className="mb-4 flex flex-wrap items-end gap-3 [&>label]:min-w-[9rem] [&>label]:flex-1">
          <Tabs<Status> label="Show" value={status} onChange={(v) => set({ status: v === 'submitted' ? '' : v, id: '' })} tabs={[['submitted', 'To check'], ['reviewed', 'Reviewed'], ['all', 'All']]} />
          <FilterSelect label="Section" value={get('section')} onChange={(v) => set({ section: v, id: '' })}
            options={[ANY, ...(sections.data ?? []).filter((s) => !filter.grade || s.grade === filter.grade).map((s) => [s.id, sectionName(s)] as const)]} />
          <FilterSelect label="Subject" value={get('subject')} onChange={(v) => set({ subject: v, id: '' })} options={[ANY, ...subjects.map((s) => [s.id, s.name] as const)]} />
          <MoreFilters active={get('grade') !== '' || get('late') !== ''}>
            <FilterSelect label="Grade" value={get('grade')} onChange={(v) => set({ grade: v, section: '', id: '' })} options={[ANY, ...GRADES.map((g) => [String(g), gradeLabel(g)] as const)]} />
            <Checkbox label="Late only" checked={get('late') === '1'} onChange={(v) => set({ late: v ? '1' : '', id: '' })} />
          </MoreFilters>
        </div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className={`lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto lg:rounded-2xl ${openId ? 'max-lg:hidden' : ''}`}>
          <QueryView query={query}>
            {(list) => list.length === 0 ? <EmptyState title={status === 'submitted' ? 'Everything is checked.' : 'No answers found.'} /> : (
              <>
                <ul className="overflow-hidden rounded-2xl bg-surface">
                  {list.map((s) => (
                    <li key={s.id} className="border-b border-line last:border-0">
                      <button type="button" aria-current={s.id === openId} onClick={() => show(s.id)}
                        className={`block w-full px-4 py-2 text-left ${s.id === openId ? 'bg-brand-soft' : 'hover:bg-sunken'}`}>
                        <span className="flex items-start justify-between gap-2">
                          <span className="font-display font-bold leading-snug">{s.learner?.list_name || 'Learner'}</span>
                          {s.status === 'reviewed' ? <span className="font-display font-bold tabular-nums text-ok">{s.score ?? 'Done'}</span> : s.is_late && <Badge label="Late" tone="danger" />}
                        </span>
                        <span className="block text-sm">{s.las?.title}</span>
                        <span className="flex flex-wrap items-center gap-x-3 text-sm text-muted"><SubjectName subject={s.subject} />{s.grade} {s.section?.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <LoadMore query={query} />
              </>
            )}
          </QueryView>
        </div>

        <div className={openId ? '' : 'max-lg:hidden'}>
          {open ? (
            <Desk key={`${open.id}${open.status}`} work={open} onBack={() => set({ id: '' })} position={index >= 0 ? `${index + 1} of ${rows.length}${query.hasNextPage ? '+' : ''}` : ''}
              previous={index > 0 ? rows[index - 1]?.id : undefined} next={index >= 0 ? rows[index + 1]?.id : undefined} onOpen={show} />
          ) : openId && single.isPending ? <SkeletonList rows={2} />
            : openId ? <EmptyState title="This answer is not available to you."><button type="button" className="link min-h-[2.75rem]" onClick={() => set({ id: '' })}>Back to the list</button></EmptyState>
            : rows.length > 0 && <EmptyState title="Choose an answer to check it." />}
        </div>
      </div>
    </>
  )
}

const SCORES = [100, 95, 90, 85, 80, 75]
const REMARKS = ['Excellent work.', 'Show your solution.', 'Check your computation.', 'Explain your answer more.', 'Please answer all items.']

function Desk({ work, position, previous, next, onOpen, onBack }: {
  work: SubmissionRow
  position: string
  previous?: string
  next?: string
  onOpen: (id: string) => void
  onBack: () => void
}) {
  const queryClient = useQueryClient()
  const { confirm, toast } = useFeedback()
  const teaches = useUser().role === 'teacher'
  const [score, setScore] = useState(work.score === null ? '' : String(work.score))
  const [feedback, setFeedback] = useState(work.feedback ?? '')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const name = work.learner?.full_name || 'Learner'

  // Moving to another answer starts reading at its top, also for screen readers.
  useEffect(() => heading.current?.focus(), [])

  const save = async (then: string | undefined) => {
    const input = form.current?.elements.namedItem('score') as HTMLInputElement
    const value = score.trim() === '' ? null : Number(score)
    // badInput: a number field reports text such as "12abc" as empty.
    if (input.validity.badInput || (value !== null && !(value >= 0 && value <= 100))) {
      setError('Score must be a number from 0 to 100.')
      input.focus()
      return
    }
    setBusy(true)
    try {
      await gradeSubmission(work.id, value, feedback)
      toast(`Saved: ${name}`)
      if (then) onOpen(then)
      await queryClient.invalidateQueries({ queryKey: ['submissions'] })
    } catch (err) {
      toast(friendlyError(err), 'error')
    } finally {
      setBusy(false)
    }
  }
  const reopen = async () => {
    if (!(await confirm({ title: 'Reopen for the learner?', body: `${name} will be able to change this work and send it again.`, confirm: 'Reopen' }))) return
    setBusy(true)
    try {
      await reopenSubmission(work.id)
      toast('Reopened')
      await queryClient.invalidateQueries({ queryKey: ['submissions'] })
    } catch (e) {
      toast(friendlyError(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      if (!busy) void save(next)
    }
  }

  return (
    <article className="overflow-hidden rounded-2xl bg-surface" aria-label={`Answer of ${name}`}>
      <div className="flex items-center gap-1 border-b border-line px-2 py-1">
        <Button variant="quiet" className="lg:hidden" onClick={onBack}><Icon name="back" />List</Button>
        <p className="flex-1 px-2 text-sm tabular-nums text-muted">{position}</p>
        <Button variant="quiet" aria-label="Previous answer" disabled={!previous} onClick={() => { if (previous) onOpen(previous) }}><Icon name="back" /></Button>
        <Button variant="quiet" aria-label="Next answer" disabled={!next} onClick={() => { if (next) onOpen(next) }}><Icon name="next" /></Button>
      </div>
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 ref={heading} tabIndex={-1} className="text-xl font-extrabold outline-none" style={{ boxShadow: 'none' }}>{name}</h2>
            <p className="mt-1 flex flex-wrap gap-x-4 text-muted"><span>{work.grade} {work.section?.name}</span><SubjectName subject={work.subject} /><span>Submitted {formatDateTime(work.submitted_at)}</span></p>
            <Link className="link mt-1 inline-flex min-h-[2.75rem] items-center" to={`/las/${work.las_id}`}>{work.las?.title ?? 'Open the LAS'}</Link>
          </div>
          <WorkBadges work={work} />
        </div>
        {work.answer_text && <p className="max-w-prose whitespace-pre-wrap leading-relaxed">{work.answer_text}</p>}
        {work.video_url && (
          <div className="rounded-lg bg-sunken p-3">
            <VideoLink url={work.video_url} label={isAllowedVideoUrl(work.video_url) ? `Watch video (${videoHost(work.video_url)})` : ''} />
            <p className="text-sm text-muted">If the link won't open, ask the learner to set sharing to 'Anyone with the link'.</p>
          </div>
        )}
      </div>

      {!teaches ? (
        <div className="border-t border-line p-4 sm:p-5">{work.status === 'reviewed' ? <ScoreAndFeedback work={work} /> : <p className="text-muted">Not checked yet. Only the teacher of this class can score it.</p>}</div>
      ) : <form ref={form} noValidate onKeyDown={onKey} onSubmit={(e: FormEvent) => { e.preventDefault(); void save(next) }} className="space-y-3 border-t border-line bg-brand-soft p-4 sm:p-5">
        <Field label="Score, 0 to 100" optional error={error}>
          {(p) => (
            <div className="flex flex-wrap items-center gap-2">
              <input {...p} name="score" className="control !w-24 font-display text-xl font-bold" type="number" inputMode="decimal" min={0} max={100} step="0.01" value={score} onChange={(e) => { setScore(e.target.value); setError(undefined) }} />
              {SCORES.map((n) => <Chip key={n} label={String(n)} onClick={() => { setScore(String(n)); setError(undefined) }} />)}
            </div>
          )}
        </Field>
        <Field label="Feedback" optional>
          {(p) => <textarea {...p} className="control" rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} />}
        </Field>
        <div className="flex flex-wrap gap-2">
          {REMARKS.map((r) => <Chip key={r} label={r} onClick={() => setFeedback((f) => (f.includes(r) ? f : `${f.trim()} ${r}`.trim()))} />)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" busy={busy}>{next ? 'Save and next' : 'Save Review'}</Button>
          {next && <Button variant="secondary" disabled={busy} onClick={() => void save(undefined)}>Save only</Button>}
          {work.status === 'reviewed' && <Button variant="quiet" disabled={busy} onClick={() => void reopen()}>Reopen for learner</Button>}
          <span className="hidden text-sm text-muted lg:inline">Ctrl + Enter saves</span>
        </div>
      </form>}
    </article>
  )
}

function Chip({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="min-h-[2.75rem] rounded-lg bg-surface px-3 font-semibold tabular-nums hover:ring-2 hover:ring-field">{label}</button>
}
