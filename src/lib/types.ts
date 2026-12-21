export type Role = 'learner' | 'teacher' | 'admin'
export type Grade = 7 | 8 | 9 | 10 | 11 | 12
export type LasStatus = 'draft' | 'pending' | 'returned' | 'published' | 'archived'
export type LasKind = 'pdf' | 'typed'
export type SubmissionStatus = 'submitted' | 'reviewed'

export interface Profile {
  id: string
  first_name: string
  last_name: string
  /** "Juan Dela Cruz", made by the database. */
  full_name: string
  /** "Dela Cruz, Juan", for lists sorted by last name. */
  list_name: string
  email: string | null
  role: Role
  section_id: string | null
  active: boolean
  /** Signed in with a temporary password from the administrator. */
  must_change_password: boolean
  created_at: string
  section: { name: string; grade: Grade; school_year: string; active: boolean } | null
}

export type PersonName = Pick<Profile, 'first_name' | 'last_name' | 'full_name' | 'list_name'>

/** What is kept in localStorage so the app can open offline. Nothing else goes there. */
export type LastProfile = Pick<Profile, 'id' | 'first_name' | 'full_name' | 'role'> & { section: { name: string; grade: Grade } | null }

export interface SubjectTag {
  name: string
  short: string
  color: string
}

export interface Subject extends SubjectTag {
  id: string
  grades: Grade[]
  head_id: string | null
  active: boolean
}

export interface Section {
  id: string
  name: string
  grade: Grade
  school_year: string
  adviser_id: string | null
  join_code: string
  active: boolean
}

export interface ClassRow {
  id: string
  section_id: string
  subject_id: string
  teacher_id: string | null
}

/** What the administrator types to create a teacher account. */
export interface NewTeacher {
  email: string
  first_name: string
  last_name: string
}

export interface SchoolYear {
  name: string
  status: 'upcoming' | 'current' | 'closed'
}

export interface Term {
  school_year: string
  term: number
  starts_on: string
  ends_on: string
}

/** A class the signed-in teacher handles. */
export interface MyClass {
  id: string
  section_id: string
  section_name: string
  grade: Grade
  subject_id: string
  subject_name: string
  short: string
  color: string
  learners: number
  waiting: number
}

/** A subject the signed-in learner takes. */
export interface MySubject extends SubjectTag {
  subject_id: string
  teacher_name: string | null
  published: number
  submitted: number
}

export interface LasSummary {
  id: string
  kind: LasKind
  title: string
  subject_id: string
  subject: SubjectTag | null
  grade: Grade
  term: number
  week: number | null
  competency: string
  file_path: string | null
  version: number
  due_date: string | null
  author_id: string
  status: LasStatus
  comment: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
  updated_at: string
  published_at: string | null
}

export interface Las extends LasSummary {
  objectives: string
  body_md: string | null
}

export interface LasNames {
  las_id: string
  title: string
  author_name: string
  reviewer_name: string | null
}

export interface Submission {
  id: string
  las_id: string
  learner_id: string
  section_id: string
  subject_id: string
  grade: Grade
  client_submission_id: string
  answer_text: string
  video_url: string | null
  status: SubmissionStatus
  is_late: boolean
  score: number | null
  feedback: string | null
  client_created_at: string | null
  submitted_at: string
  reviewed_by: string | null
  reviewed_at: string | null
}

export interface SubmissionRow extends Submission {
  learner: PersonName | null
  las: { title: string } | null
  section: { name: string } | null
  subject: SubjectTag | null
}

export interface AuditRow {
  id: number
  actor: string | null
  action: string
  target_type: string | null
  target_id: string | null
  meta: Record<string, unknown>
  created_at: string
}

export type OutboxState = 'pending' | 'syncing' | 'failed'

export interface OutboxItem {
  clientId: string
  learnerId: string
  lasId: string
  lasTitle: string
  answer: string
  video: string
  createdAt: string
  state: OutboxState
  error?: string
}

export interface DownloadRecord {
  id: string
  owner: string
  savedAt: string
  size: number
  authorName: string | null
  las: Las
  blob?: Blob
}

/** Unsent typing, kept on this device so closing the app never loses it. */
export interface Draft {
  key: string
  answer: string
  video: string
  savedAt: string
}
