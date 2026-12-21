import { createClient } from '@supabase/supabase-js'
import { UserError } from './errors'
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase'
import type {
  AuditRow, ClassRow, Grade, Las, LasKind, LasNames, LasStatus, LasSummary, MyClass, MySubject, PersonName, Profile, Role, SchoolYear, Section,
  Subject, SubjectTag, Submission, SubmissionRow, SubmissionStatus, NewTeacher, Term,
} from './types'

export const PAGE_SIZE = 20
const BUCKET = 'las'
const TAG = 'subject:subjects(name,short,color)'
const SUMMARY =
  'id,kind,title,subject_id,grade,term,week,competency,file_path,version,due_date,author_id,status,comment,reviewed_by,reviewed_at,created_at,updated_at,published_at,subject:subjects(name,short,color)'

interface Result { data: unknown; error: unknown }

/** Throw on error, otherwise return the rows as the type the query is known to produce. */
function unwrap<T>({ data, error }: Result): T {
  if (error) throw error
  return data as T
}

function countOf({ count, error }: { count: number | null; error: unknown }): number {
  if (error) throw error
  return count ?? 0
}

/** Quote user text for a PostgREST `or=(col.ilike."%text%")` filter. */
function ilikeAny(columns: string[], text: string): string {
  const like = text.replace(/[\\%_]/g, '\\$&').replace(/[\\"]/g, '\\$&')
  return columns.map((c) => `${c}.ilike."%${like}%"`).join(',')
}

// ===== Profiles =====

const PROFILE = '*,section:sections!profiles_section_id_fkey(name,grade,school_year,active)'

export async function fetchProfile(id: string): Promise<Profile | null> {
  // Without a session the request would run as a visitor and wrongly look like "no profile".
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new UserError('Please sign in again.')
  return unwrap<Profile | null>(await supabase.from('profiles').select(PROFILE).eq('id', id).maybeSingle())
}

export interface PeopleFilter {
  search?: string
  role?: Role
  /** A section id, or 'none' for people without one. */
  section?: string
}

export async function listProfiles(filter: PeopleFilter, page: number, size = PAGE_SIZE): Promise<Profile[]> {
  let q = supabase.from('profiles').select(PROFILE)
  if (filter.search) q = q.or(ilikeAny(['full_name', 'list_name', 'email'], filter.search))
  if (filter.role) q = q.eq('role', filter.role)
  if (filter.section === 'none') q = q.is('section_id', null)
  else if (filter.section) q = q.eq('section_id', filter.section)
  return unwrap(await q.order('list_name').order('id').range(page * size, (page + 1) * size - 1))
}

export type StaffName = Pick<Profile, 'id' | 'full_name' | 'list_name' | 'email'>

/** Teachers, for choosing advisers, class teachers and subject heads. */
export async function listStaff(): Promise<StaffName[]> {
  return unwrap(await supabase.from('profiles').select('id,full_name,list_name,email').eq('role', 'teacher').eq('active', true).order('list_name').limit(1000))
}

export async function updateProfile(id: string, change: Partial<Pick<Profile, 'role' | 'section_id' | 'active' | 'first_name' | 'last_name'>>): Promise<Profile> {
  return unwrap(await supabase.from('profiles').update(change).eq('id', id).select(PROFILE).single())
}

export async function joinSection(code: string): Promise<void> {
  unwrap(await supabase.rpc('join_section', { p_code: code }))
}

// ===== School setup =====

export async function listSubjects(): Promise<Subject[]> {
  return unwrap(await supabase.from('subjects').select('*').order('name'))
}

export async function saveSubject(id: string | null, input: Omit<Subject, 'id'>): Promise<Subject> {
  const table = supabase.from('subjects')
  return unwrap(await (id ? table.update(input).eq('id', id) : table.insert(input)).select().single())
}

export async function addSubjectToSections(id: string): Promise<number> {
  return unwrap(await supabase.rpc('add_subject_to_sections', { p_subject: id }))
}

export async function listSections(): Promise<Section[]> {
  return unwrap(await supabase.from('sections').select('*').eq('active', true).order('grade').order('name').limit(1000))
}

export async function getSection(id: string): Promise<Section | null> {
  return unwrap(await supabase.from('sections').select('*').eq('id', id).maybeSingle())
}

export async function saveSection(id: string | null, input: Pick<Section, 'name' | 'grade' | 'school_year' | 'adviser_id'>): Promise<Section> {
  const table = supabase.from('sections')
  return unwrap(await (id ? table.update(input).eq('id', id) : table.insert(input)).select().single())
}

export async function renewJoinCode(id: string): Promise<string> {
  return unwrap(await supabase.rpc('renew_join_code', { p_section: id }))
}

export async function yearSections(year: string): Promise<Section[]> {
  return unwrap(await supabase.from('sections').select('*').eq('school_year', year).order('grade').order('name').limit(1000))
}

/**
 * Creates a teacher account with a temporary password. The database gives a one-time code that only works for this
 * email, and a separate client signs the teacher up with it, so the administrator stays signed in as themselves.
 * Returns false when Supabase still wants the teacher to confirm their email first.
 */
export async function createTeacher(teacher: NewTeacher, password: string): Promise<boolean> {
  const code = unwrap<string>(await supabase.rpc('add_teacher', { p_email: teacher.email, p_first: teacher.first_name, p_last: teacher.last_name }))
  const other = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'las-connect-new-teacher' } })
  const { data, error } = await other.auth.signUp({
    email: teacher.email,
    password,
    options: { data: { first_name: teacher.first_name, last_name: teacher.last_name, code }, emailRedirectTo: window.location.origin },
  })
  if (error) {
    if (error.code === 'user_already_exists') throw new UserError('This email already has an account. Find it in the list and change its role to Teacher.')
    if (error.code === 'weak_password') throw new UserError('This password is too easy to guess. Make a new one.')
    if (error.status === 429) throw new UserError('Too many new accounts at once. Wait a few minutes and try again.')
    throw error
  }
  return !!data.session
}

export async function passwordChanged(): Promise<void> {
  unwrap(await supabase.rpc('password_changed'))
}

/** The newest first. */
export async function listYears(): Promise<SchoolYear[]> {
  return unwrap(await supabase.from('school_years').select('*').order('name', { ascending: false }))
}

export async function addSchoolYear(year: string, copy: boolean): Promise<void> {
  unwrap(await supabase.rpc('add_school_year', { p_year: year, p_copy: copy }))
}

export async function openSchoolYear(year: string): Promise<void> {
  unwrap(await supabase.rpc('open_school_year', { p_year: year }))
}

export async function deleteSchoolYear(year: string): Promise<void> {
  unwrap(await supabase.rpc('delete_school_year', { p_year: year }))
}

export async function listTerms(): Promise<Term[]> {
  return unwrap(await supabase.from('terms').select('*').order('starts_on'))
}

/** Start and end of each term, in order: six dates. */
export async function setTerms(year: string, dates: string[]): Promise<void> {
  unwrap(await supabase.rpc('set_terms', { p_year: year, p_dates: dates }))
}

export async function sectionClasses(sectionId: string): Promise<ClassRow[]> {
  return unwrap(await supabase.from('classes').select('*').eq('section_id', sectionId))
}

export async function setClassTeacher(id: string, teacherId: string | null): Promise<void> {
  unwrap(await supabase.from('classes').update({ teacher_id: teacherId }).eq('id', id).select().single())
}

export async function addClass(sectionId: string, subjectId: string): Promise<void> {
  unwrap(await supabase.from('classes').insert({ section_id: sectionId, subject_id: subjectId }).select().single())
}

export async function removeClass(id: string): Promise<void> {
  unwrap(await supabase.from('classes').delete().eq('id', id).select('id').single())
}

export interface ClassInfo extends ClassRow {
  section: { name: string; grade: Grade; school_year: string; active: boolean } | null
  subject: SubjectTag | null
}

export async function getClass(id: string): Promise<ClassInfo | null> {
  return unwrap(await supabase.from('classes').select(`*,section:sections(name,grade,school_year,active),${TAG}`).eq('id', id).maybeSingle())
}

export async function myClasses(): Promise<MyClass[]> {
  return unwrap(await supabase.rpc('my_classes'))
}

export async function myClassesOf(year: string): Promise<MyClass[]> {
  return unwrap(await supabase.rpc('my_classes', { p_year: year }))
}

export async function myLearning(): Promise<MySubject[]> {
  return unwrap(await supabase.rpc('my_learning'))
}

/** Published LAS this learner has not sent yet, most urgent first. */
export async function myTodo(limit: number): Promise<Las[]> {
  return unwrap(await supabase.rpc('my_todo', { p_limit: limit }))
}

// ===== LAS =====

export interface LasFilter {
  search?: string
  subjectId?: string
  /** Any of these subjects. */
  subjectIds?: string[]
  grade?: Grade
  term?: number
  week?: number
  kind?: LasKind
  status?: LasStatus
  authorId?: string
  order?: 'newest' | 'oldest-update'
}

export async function listLas(filter: LasFilter, page: number, size = PAGE_SIZE): Promise<LasSummary[]> {
  let q = supabase.from('las').select(SUMMARY)
  if (filter.search) q = q.or(ilikeAny(['title', 'competency'], filter.search))
  if (filter.subjectId) q = q.eq('subject_id', filter.subjectId)
  if (filter.subjectIds) q = q.in('subject_id', filter.subjectIds)
  if (filter.grade) q = q.eq('grade', filter.grade)
  if (filter.term) q = q.eq('term', filter.term)
  if (filter.week) q = q.eq('week', filter.week)
  if (filter.kind) q = q.eq('kind', filter.kind)
  if (filter.status) q = q.eq('status', filter.status)
  if (filter.authorId) q = q.eq('author_id', filter.authorId)
  if (filter.order === 'oldest-update') q = q.order('updated_at')
  else q = q.order('published_at', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false })
  return unwrap(await q.order('id').range(page * size, (page + 1) * size - 1))
}

export async function getLas(id: string): Promise<Las | null> {
  return unwrap(await supabase.from('las').select(`*,${TAG}`).eq('id', id).maybeSingle())
}

export async function countLas(filter: { status?: LasStatus; authorId?: string; subjectIds?: string[] }): Promise<number> {
  let q = supabase.from('las').select('id', { count: 'exact', head: true })
  if (filter.status) q = q.eq('status', filter.status)
  if (filter.authorId) q = q.eq('author_id', filter.authorId)
  if (filter.subjectIds) q = q.in('subject_id', filter.subjectIds)
  return countOf(await q)
}

export async function lasVersions(ids: string[]): Promise<Pick<Las, 'id' | 'version' | 'status'>[]> {
  if (ids.length === 0) return []
  return unwrap(await supabase.from('las').select('id,version,status').in('id', ids))
}

/** Author, reviewer and title by LAS id. Names are extra: if they cannot be loaded the screen still works. */
export async function lasNames(ids: string[]): Promise<Record<string, LasNames>> {
  if (ids.length === 0) return {}
  const { data, error } = await supabase.rpc('las_names', { p_ids: [...new Set(ids)] })
  if (error) return {}
  return Object.fromEntries((data as LasNames[]).map((n) => [n.las_id, n]))
}

export type LasInput = Pick<
  Las, 'kind' | 'title' | 'subject_id' | 'grade' | 'term' | 'week' | 'competency' | 'objectives' | 'body_md' | 'file_path' | 'due_date' | 'version'
> & { status: 'draft' | 'pending' }

export async function insertLas(authorId: string, input: LasInput): Promise<Las> {
  return unwrap(await supabase.from('las').insert({ ...input, author_id: authorId }).select(`*,${TAG}`).single())
}

/**
 * Change a LAS only if it is still exactly what the user was looking at. This stops an administrator from
 * approving text the teacher changed a moment ago, and an author from overwriting a review decision.
 */
export async function updateLas(seen: Pick<Las, 'id' | 'updated_at'>, change: Partial<Omit<Las, 'subject'>>): Promise<Las> {
  const rows = unwrap<Las[]>(
    await supabase.from('las').update(change).eq('id', seen.id).eq('updated_at', seen.updated_at).select(`*,${TAG}`),
  )
  if (!rows[0]) throw new UserError('This LAS was changed since you opened it, or you can no longer edit it. Reload the page and try again.')
  return rows[0]
}

export async function deleteLas(las: Pick<Las, 'id' | 'file_path'>): Promise<void> {
  const rows = unwrap<{ id: string }[]>(await supabase.from('las').delete().eq('id', las.id).select('id'))
  if (!rows[0]) throw new UserError('You are not allowed to do that.')
  if (las.file_path) await removeFile(las.file_path)
}

// ===== PDF files =====

/** XMLHttpRequest, because fetch (used by supabase-js) cannot report upload progress. */
export async function uploadPdf(userId: string, file: File, onProgress: (percent: number) => void): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new UserError('Please sign in again.')
  const path = `${userId}/${crypto.randomUUID()}.pdf`
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY)
    xhr.setRequestHeader('Content-Type', 'application/pdf')
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)) }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve()
      let message = ''
      let statusCode: string | number = xhr.status
      try {
        const body = JSON.parse(xhr.responseText) as { message?: string; statusCode?: string }
        message = body.message ?? ''
        statusCode = body.statusCode ?? statusCode
      } catch { /* not JSON: the status code is enough */ }
      if (Number(statusCode) === 413) return reject(new UserError('This PDF is larger than 10 MB. Make it smaller and try again.'))
      if (Number(statusCode) === 415) return reject(new UserError('Only PDF files are accepted. Save your file as a PDF and try again.'))
      reject({ message, statusCode })
    }
    xhr.onerror = () => reject(new TypeError('Failed to fetch'))
    xhr.send(file)
  })
  return path
}

/** Best effort: a leftover file is private and harmless, so it must not turn a finished action into an error. */
export async function removeFile(path: string): Promise<void> {
  await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined)
}

export async function signedUrl(path: string): Promise<string> {
  return unwrap<{ signedUrl: string }>(await supabase.storage.from(BUCKET).createSignedUrl(path, 3600)).signedUrl
}

// ===== Submissions =====

export async function mySubmission(learnerId: string, lasId: string): Promise<Submission | null> {
  return unwrap(await supabase.from('submissions').select('*').eq('learner_id', learnerId).eq('las_id', lasId).maybeSingle())
}

export async function mySubmissions(learnerId: string, page: number, filter: { status?: SubmissionStatus; size?: number } = {}): Promise<Submission[]> {
  const size = filter.size ?? PAGE_SIZE
  let q = supabase.from('submissions').select('*').eq('learner_id', learnerId)
  if (filter.status) q = q.eq('status', filter.status).order('reviewed_at', { ascending: false })
  return unwrap(await q.order('submitted_at', { ascending: false }).order('id').range(page * size, (page + 1) * size - 1))
}

/** Every sheet this learner sent, oldest first, for drawing their cloth. */
export async function myBands(learnerId: string): Promise<{ id: string; las_id: string; subject_id: string }[]> {
  const rows = unwrap<{ id: string; las_id: string; subject_id: string }[]>(
    await supabase.from('submissions').select('id,las_id,subject_id,las!inner(status,grade)').eq('learner_id', learnerId)
      .eq('las.status', 'published').order('submitted_at', { ascending: false }).limit(500),
  )
  return rows.reverse()
}

export interface SubmissionFilter {
  sectionId?: string
  subjectId?: string
  grade?: Grade
  status?: SubmissionStatus
  lateOnly?: boolean
}

const WORK = `*,learner:profiles!submissions_learner_id_fkey(first_name,last_name,full_name,list_name),las(title),section:sections(name),${TAG}`

export async function getSubmission(id: string): Promise<SubmissionRow | null> {
  return unwrap(await supabase.from('submissions').select(WORK).eq('id', id).maybeSingle())
}

export async function listSubmissions(filter: SubmissionFilter, page: number, size = PAGE_SIZE): Promise<SubmissionRow[]> {
  let q = supabase.from('submissions').select(WORK)
  if (filter.sectionId) q = q.eq('section_id', filter.sectionId)
  if (filter.subjectId) q = q.eq('subject_id', filter.subjectId)
  if (filter.grade) q = q.eq('grade', filter.grade)
  if (filter.status) q = q.eq('status', filter.status)
  if (filter.lateOnly) q = q.eq('is_late', true)
  return unwrap(await q.order('submitted_at', { ascending: false }).order('id').range(page * size, (page + 1) * size - 1))
}

export async function allSubmissions(filter: SubmissionFilter): Promise<SubmissionRow[]> {
  const rows: SubmissionRow[] = []
  for (let page = 0; ; page++) {
    const batch = await listSubmissions(filter, page, 500)
    rows.push(...batch)
    if (batch.length < 500) return rows
  }
}

export async function countSubmissions(filter: SubmissionFilter): Promise<number> {
  let q = supabase.from('submissions').select('id', { count: 'exact', head: true })
  if (filter.status) q = q.eq('status', filter.status)
  return countOf(await q)
}

export interface ClassProgress {
  learners: (PersonName & { id: string })[]
  sheets: LasSummary[]
  /** Key: learner id + LAS id. */
  work: Map<string, Pick<Submission, 'id' | 'las_id' | 'learner_id' | 'status' | 'score' | 'is_late'>>
}

/** Everything for the class grid of one term. Submissions are read in pages because a class can pass 1,000 rows. */
export async function classProgress(cls: { section_id: string; subject_id: string; grade: Grade }, term: number): Promise<ClassProgress> {
  const [learners, sheets] = await Promise.all([
    supabase.from('profiles').select('id,first_name,last_name,full_name,list_name').eq('section_id', cls.section_id).eq('role', 'learner').eq('active', true).order('list_name').limit(500)
      .then((r) => unwrap<ClassProgress['learners']>(r)),
    supabase.from('las').select(SUMMARY).eq('status', 'published').eq('subject_id', cls.subject_id).eq('grade', cls.grade).eq('term', term)
      .order('week', { nullsFirst: false }).order('published_at').limit(200).then((r) => unwrap<LasSummary[]>(r)),
  ])
  const work: ClassProgress['work'] = new Map()
  for (let from = 0; sheets.length > 0; from += 1000) {
    const rows = unwrap<(typeof work extends Map<string, infer V> ? V : never)[]>(
      await supabase.from('submissions').select('id,las_id,learner_id,status,score,is_late').eq('section_id', cls.section_id)
        .eq('subject_id', cls.subject_id).in('las_id', sheets.map((s) => s.id)).order('id').range(from, from + 999),
    )
    rows.forEach((r) => work.set(r.learner_id + r.las_id, r))
    if (rows.length < 1000) break
  }
  return { learners, sheets, work }
}

/** The same for a closed year. Its learners have moved on, so they are found through the answers they sent. */
export async function pastProgress(cls: { section_id: string; subject_id: string }, term: number): Promise<ClassProgress> {
  type Row = Pick<Submission, 'id' | 'las_id' | 'learner_id' | 'status' | 'score' | 'is_late'> & { learner: PersonName | null }
  const rows: Row[] = []
  for (let from = 0; ; from += 1000) {
    const batch = unwrap<Row[]>(
      await supabase.from('submissions').select('id,las_id,learner_id,status,score,is_late,learner:profiles!submissions_learner_id_fkey(first_name,last_name,full_name,list_name)')
        .eq('section_id', cls.section_id).eq('subject_id', cls.subject_id).order('id').range(from, from + 999),
    )
    rows.push(...batch)
    if (batch.length < 1000) break
  }
  const ids = [...new Set(rows.map((r) => r.las_id))]
  const sheets = (await inChunks<LasSummary>('las', SUMMARY, ids)).filter((l) => l.term === term)
    .sort((a, b) => (a.week ?? 99) - (b.week ?? 99) || (a.published_at ?? '').localeCompare(b.published_at ?? ''))
  const learners = new Map<string, ClassProgress['learners'][number]>()
  for (const r of rows) if (r.learner) learners.set(r.learner_id, { ...r.learner, id: r.learner_id })
  return {
    learners: [...learners.values()].sort((a, b) => a.list_name.localeCompare(b.list_name)),
    sheets, work: new Map(rows.map((r) => [r.learner_id + r.las_id, r])),
  }
}

export async function gradeSubmission(id: string, score: number | null, feedback: string): Promise<void> {
  unwrap(await supabase.rpc('grade_submission', { p_id: id, p_score: score, p_feedback: feedback }))
}

export async function reopenSubmission(id: string): Promise<void> {
  unwrap(await supabase.rpc('reopen_submission', { p_id: id }))
}

// ===== Reports =====

export interface SchoolReport {
  las: Partial<Record<LasStatus, number>>
  users: Partial<Record<Role, number>>
  submissions: { total: number; reviewed: number; late: number }
  no_section: number
  no_teacher: number
  sections: { id: string; name: string; grade: Grade; learners: number; sheets: number; sent: number; waiting: number }[]
  subjects: { id: string; name: string; color: string; head_id: string | null; published: number; pending: number }[]
}

export async function schoolReport(): Promise<SchoolReport> {
  return unwrap(await supabase.rpc('school_report'))
}

export interface ActivityEntry extends AuditRow {
  actorName: string
  target: string
}

async function inChunks<T>(table: string, columns: string, ids: string[]): Promise<T[]> {
  const unique = [...new Set(ids)]
  const chunks = Array.from({ length: Math.ceil(unique.length / 80) }, (_, i) => unique.slice(i * 80, i * 80 + 80))
  const results = await Promise.all(chunks.map(async (c) => unwrap<T[]>(await supabase.from(table).select(columns).in('id', c))))
  return results.flat()
}

export async function listActivity(action: string, limit: number): Promise<ActivityEntry[]> {
  let q = supabase.from('audit_log').select('*')
  if (action) q = q.eq('action', action)
  const rows = unwrap<AuditRow[]>(await q.order('id', { ascending: false }).limit(limit))

  const ids = rows.flatMap((r) => [r.actor, r.target_type === 'profile' ? r.target_id : null]).filter((v) => v !== null)
  const profiles = await inChunks<{ id: string; full_name: string; email: string | null }>('profiles', 'id,full_name,email', ids)
  const people = new Map(profiles.map((p) => [p.id, p.full_name || p.email || p.id]))
  return rows.map((r) => ({
    ...r,
    actorName: r.actor ? (people.get(r.actor) ?? 'Deleted user') : 'System',
    target: (typeof r.meta.title === 'string' ? r.meta.title : people.get(r.target_id ?? '')) ?? r.target_id ?? '',
  }))
}
