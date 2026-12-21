import { useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useBlocker, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useFeedback } from '../../components/feedback'
import { Badge, Button, Card, EmptyState, Field, PageTitle, QueryView, SkeletonList, Tabs } from '../../components/ui'
import { getLas, insertLas, lasNames, myClasses, removeFile, updateLas, uploadPdf, type LasInput } from '../../lib/api'
import { formatSize, formatTime } from '../../lib/dates'
import { friendlyError, isNetworkError } from '../../lib/errors'
import { gradeLabel, LAS_STATUS, NOT_ALLOWED } from '../../lib/labels'
import type { Grade, Las, LasKind } from '../../lib/types'
import { validateLas, validatePdf, type LasForm, type LasFormErrors } from '../../lib/validators'
import { useDebounced } from '../../lib/useDebounced'
import { useSubjects } from '../../lib/useSubjects'
import { useUser } from '../auth/AuthProvider'
import { useHeadedSubjects } from '../auth/useIsHead'
import { MarkdownField } from './MarkdownField'

const Markdown = lazy(() => import('../../components/Markdown'))

export default function EditorPage() {
  const { id = '' } = useParams()
  const user = useUser()
  const isNew = id === 'new'
  const query = useQuery({
    queryKey: ['las-edit', id],
    queryFn: () => getLas(id),
    enabled: !isNew,
    staleTime: Infinity,
    gcTime: 5000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  // New and saved LAS render in the same place, so the first save does not reset what is on screen.
  return (
    <QueryView query={isNew ? { data: null, error: null, isPending: false, refetch: query.refetch } : query}>
      {(row) => isNew || row?.author_id === user.id ? <EditorForm initial={row} /> : <EmptyState title={NOT_ALLOWED} />}
    </QueryView>
  )
}

const toForm = (las: Las | null): LasForm => ({
  title: las?.title ?? '',
  subject_id: las?.subject_id ?? '',
  grade: las ? String(las.grade) : '',
  term: las ? String(las.term) : '',
  week: las?.week ? String(las.week) : '',
  competency: las?.competency ?? '',
  objectives: las?.objectives ?? '',
  due_date: las?.due_date ?? '',
  body_md: las?.body_md ?? '',
})

function EditorForm({ initial }: { initial: Las | null }) {
  const user = useUser()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const { toast, confirm } = useFeedback()
  const [row, setRow] = useState(initial)
  const [kind, setKind] = useState<LasKind>(initial?.kind ?? (params.get('mode') === 'pdf' ? 'pdf' : 'typed'))
  const [form, setForm] = useState(() => toForm(initial))
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<LasFormErrors>({})
  const [view, setView] = useState<'write' | 'preview'>('write')
  const [saving, setSaving] = useState<'draft' | 'pending' | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const { subjects } = useSubjects()
  const headed = useHeadedSubjects()
  // A head's own LAS is published at once. Nobody else approves it.
  const publishes = !!form.subject_id && headed.includes(form.subject_id)
  const classes = useQuery({ queryKey: ['submissions', 'classes'], queryFn: myClasses })
  const reviewer = useQuery({ queryKey: ['names', 'las', row?.id], queryFn: () => lasNames([row?.id ?? '']), enabled: !!row?.comment })
  // Each subject and grade this teacher teaches. The database refuses any other.
  const presets = [...new Map((classes.data ?? []).map((c) => [`${c.subject_id}|${c.grade}`, c])).values()]
    .sort((x, y) => x.subject_name.localeCompare(y.subject_name) || x.grade - y.grade)
  const choices = presets.map((c) => ({ value: `${c.subject_id}|${c.grade}`, label: `${c.subject_name}, ${gradeLabel(c.grade)}` }))
  // A LAS made before a class moved to someone else keeps its subject and grade.
  if (form.subject_id && form.grade && !choices.some((o) => o.value === `${form.subject_id}|${form.grade}`)) {
    const name = subjects.find((x) => x.id === form.subject_id)?.name ?? 'Subject'
    choices.push({ value: `${form.subject_id}|${form.grade}`, label: `${name}, ${gradeLabel(Number(form.grade) as Grade)}` })
  }
  const preview = useDebounced(form.body_md, 250)
  const fileInput = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)

  // A ref as well as state: leaving right after a save must not see the old value.
  const dirtyRef = useRef(false)
  const [dirty, setDirtyState] = useState(false)
  const setDirty = (v: boolean) => {
    dirtyRef.current = v
    setDirtyState(v)
  }

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const blocker = useBlocker(() => dirtyRef.current)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirm({ title: 'Leave without saving?', body: 'Your changes have not been saved and will be lost.', confirm: 'Leave', danger: true })
      .then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker, confirm])

  const set = (change: Partial<LasForm>) => {
    setForm((f) => ({ ...f, ...change }))
    setErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(change).map((k) => [k, undefined])) }))
    setDirty(true)
    setSaved(null)
  }

  const pickFile = async (picked: File | undefined) => {
    if (fileInput.current) fileInput.current.value = ''
    if (!picked) return
    const problem = validatePdf(picked)
    setErrors((e) => ({ ...e, file: problem ?? undefined }))
    if (problem) return
    if (row && !(await confirm({ title: 'Replace the PDF?', body: `"${picked.name}" will replace the current file when you save. The old file will be deleted.`, confirm: 'Replace PDF' }))) return
    setFile(picked)
    setDirty(true)
    setSaved(null)
  }

  const store = async (input: LasInput): Promise<Las> => {
    if (!file) return row ? updateLas(row, input) : insertLas(user.id, input)
    setProgress(0)
    const path = await uploadPdf(user.id, file, setProgress)
    let result: Las
    try {
      const withFile = { ...input, file_path: path }
      result = row ? await updateLas(row, withFile) : await insertLas(user.id, withFile)
    } catch (e) {
      // After a dropped connection the row may have been saved, so keep the file it would point to.
      if (!isNetworkError(e)) await removeFile(path)
      throw e
    }
    if (row?.file_path) await removeFile(row.file_path)
    return result
  }

  const save = async (status: 'draft' | 'pending') => {
    const found = validateLas(form)
    if (kind === 'pdf' && !file && !row?.file_path) found.file = errors.file ?? 'Choose a PDF file.'
    if (kind === 'typed' && status === 'pending' && !form.body_md.trim()) found.body_md = 'Write the lesson before submitting it for review.'
    setErrors(found)
    setFailed(null)
    if (Object.keys(found).length) {
      if (found.body_md) setView('write')
      requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    if (status === 'pending' && publishes && !(await confirm({ title: 'Publish now?', body: 'You head this subject, so your LAS is published right away. Learners will see it, and it cannot be edited after.', confirm: 'Publish' }))) return
    setSaving(status)
    try {
      const changed = kind === 'typed' || !!file
      const result = await store({
        kind,
        title: form.title.trim(),
        subject_id: form.subject_id,
        grade: Number(form.grade) as Grade,
        term: Number(form.term),
        week: form.week.trim() ? Number(form.week) : null,
        competency: form.competency.trim(),
        objectives: form.objectives.trim(),
        body_md: kind === 'typed' ? form.body_md : null,
        file_path: row?.file_path ?? null,
        due_date: form.due_date || null,
        version: row ? row.version + (changed ? 1 : 0) : 1,
        status,
      })
      setDirty(false)
      setFile(null)
      setRow(result)
      queryClient.setQueryData(['las-edit', result.id], result)
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'las-edit' })
      if (status === 'pending') {
        toast(result.status === 'published' ? 'Published'
          : subjects.find((x) => x.id === result.subject_id)?.head_id ? 'Submitted for review'
          : 'Submitted. It waits until the administrator chooses a head for this subject.')
        navigate('/create')
      } else {
        setSaved(formatTime(new Date()))
        if (!row) navigate(`/create/${result.id}`, { replace: true })
      }
    } catch (e) {
      setFailed(friendlyError(e))
    } finally {
      setSaving(null)
      setProgress(null)
    }
  }

  if (row && !['draft', 'pending', 'returned'].includes(row.status)) {
    return <EmptyState title="A published or archived LAS cannot be edited." />
  }

  return (
    <div ref={root}>
      <PageTitle title={row ? 'Edit LAS' : 'New LAS'}>{row && <Badge {...LAS_STATUS[row.status]} />}</PageTitle>
      {row?.comment && (
        <div className="mb-4 rounded-2xl bg-danger-soft p-4">
          <p className="font-semibold text-danger">{reviewer.data?.[row.id]?.reviewer_name ? `Returned by ${reviewer.data[row.id].reviewer_name}` : 'Reviewer comment'}</p>
          <p className="whitespace-pre-wrap">{row.comment}</p>
        </div>
      )}
      {!row && (
        <div className="mb-4">
          <Tabs label="How to make this LAS" value={kind} onChange={(k) => { setKind(k); setErrors({}) }} tabs={[['typed', 'Type a LAS'], ['pdf', 'Upload PDF']]} />
        </div>
      )}
      <fieldset disabled={saving !== null} className="min-w-0 space-y-3">
        <Card className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <Field label="Title" error={errors.title} className="col-span-2 md:col-span-6">
            {(p) => <input {...p} className="control" maxLength={150} value={form.title} onChange={(e) => set({ title: e.target.value })} />}
          </Field>
          <Field label="Subject and grade" error={errors.subject_id ?? errors.grade} className="col-span-2 md:col-span-4"
            hint={classes.data && presets.length === 0 ? 'You have no classes yet. The administrator assigns them in School.' : 'Only the subjects and grades you teach.'}>
            {(p) => (
              <select {...p} className="control" value={form.subject_id && form.grade ? `${form.subject_id}|${form.grade}` : ''}
                onChange={(e) => { const [subject_id = '', grade = ''] = e.target.value.split('|'); set({ subject_id, grade }) }}>
                <option value="">Choose your class</option>
                {choices.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            )}
          </Field>
          <Field label="Term" error={errors.term} className="md:col-span-2">
            {(p) => (
              <select {...p} className="control" value={form.term} onChange={(e) => set({ term: e.target.value })}>
                <option value="">Choose a term</option>
                {[1, 2, 3].map((t) => <option key={t} value={t}>Term {t}</option>)}
              </select>
            )}
          </Field>
          <Field label="Week" optional error={errors.week} className="md:col-span-2">
            {(p) => <input {...p} className="control" type="number" inputMode="numeric" min={1} max={20} value={form.week} onChange={(e) => set({ week: e.target.value })} />}
          </Field>
          <Field label="Learning competency or code" error={errors.competency} className="col-span-2 md:col-span-6">
            {(p) => <input {...p} className="control" value={form.competency} onChange={(e) => set({ competency: e.target.value })} />}
          </Field>
          <Field label="Due date" optional className="md:col-span-2">
            {(p) => <input {...p} className="control" type="date" value={form.due_date} onChange={(e) => set({ due_date: e.target.value })} />}
          </Field>
          <Field label="Objectives" optional className="col-span-2 md:col-span-6">
            {(p) => <textarea {...p} className="control" rows={3} value={form.objectives} onChange={(e) => set({ objectives: e.target.value })} />}
          </Field>
        </Card>

        {kind === 'typed' ? (
          <div className="grid items-start gap-3 xl:grid-cols-2">
            {/* On a wide screen the lesson and its preview sit side by side. On a phone, one at a time. */}
            <div className="xl:hidden"><Tabs label="Lesson view" value={view} onChange={setView} tabs={[['write', 'Write'], ['preview', 'Preview']]} /></div>
            <Card className={`space-y-3 ${view === 'write' ? '' : 'max-xl:hidden'}`}>
              <MarkdownField value={form.body_md} error={errors.body_md} onChange={(body_md) => set({ body_md })} />
            </Card>
            <section aria-label="Preview" className={`rounded-xl bg-surface p-4 xl:sticky xl:top-6 xl:max-h-[calc(100dvh-3rem)] xl:overflow-y-auto ${view === 'preview' ? '' : 'max-xl:hidden'}`}>
              <p className="mb-4 font-semibold text-muted">What learners see</p>
              {preview.trim() ? <Suspense fallback={<SkeletonList rows={1} />}><Markdown text={preview} /></Suspense> : <EmptyState title="Nothing to preview yet." />}
            </section>
          </div>
        ) : (
          <Card>
            <Field label="PDF file" error={errors.file} hint="PDF only, up to 10 MB.">
              {(p) => (
                <div>
                  <input {...p} ref={fileInput} type="file" accept="application/pdf,.pdf" className="peer sr-only" onChange={(e) => void pickFile(e.target.files?.[0])} />
                  <label htmlFor={p.id} className="inline-flex min-h-[2.75rem] cursor-pointer items-center rounded-xl border-2 border-field px-5 font-display font-bold hover:bg-sunken peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold">
                    {row ? 'Replace PDF' : file ? 'Choose another file' : 'Choose file'}
                  </label>
                  <p className="mt-2">{file ? `${file.name} (${formatSize(file.size)})` : row ? 'The current PDF stays unless you replace it.' : 'No file chosen.'}</p>
                </div>
              )}
            </Field>
            {progress !== null && (
              <div className="mt-3">
                <p id="upload-label" className="mb-1 font-medium">Uploading: {progress}%</p>
                <div role="progressbar" aria-labelledby="upload-label" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-sunken">
                  <div className="h-full bg-brand" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}
          </Card>
        )}

        {failed && <p role="alert" className="font-medium text-danger">{failed}</p>}
        <div className="flex flex-wrap items-center gap-3 lg:sticky lg:bottom-4 lg:z-20 lg:rounded-2xl lg:bg-surface lg:p-3 lg:shadow-xl lg:ring-1 lg:ring-line">
          <Button variant="secondary" busy={saving === 'draft'} onClick={() => void save('draft')}>Save Draft</Button>
          <Button busy={saving === 'pending'} onClick={() => void save('pending')}>{publishes ? 'Publish' : 'Submit for Review'}</Button>
          <p aria-live="polite" className="text-muted">{saved ? `Saved at ${saved}` : dirty ? 'Changes not saved' : ''}</p>
        </div>
      </fieldset>
    </div>
  )
}
