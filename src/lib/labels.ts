import type { Grade, LasKind, LasStatus, OutboxState, Role, SchoolYear, SubmissionStatus } from './types'

/** Every label and status colour in the app lives here. */

export type Tone = 'neutral' | 'ok' | 'warn' | 'danger' | 'info'

export interface Badge {
  label: string
  tone: Tone
}

export const GRADES: readonly Grade[] = [7, 8, 9, 10, 11, 12]
export const gradeLabel = (grade: number) => `Grade ${grade}`

export const ROLES: readonly Role[] = ['learner', 'teacher', 'admin']
export const ROLE_LABEL: Record<Role, string> = { learner: 'Learner', teacher: 'Teacher', admin: 'Administrator' }

export const LAS_STATUSES: readonly LasStatus[] = ['draft', 'pending', 'returned', 'published', 'archived']
export const LAS_STATUS: Record<LasStatus, Badge> = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending: { label: 'Pending Review', tone: 'warn' },
  returned: { label: 'Returned', tone: 'danger' },
  published: { label: 'Published', tone: 'ok' },
  archived: { label: 'Archived', tone: 'neutral' },
}

export const KIND_LABEL: Record<LasKind, string> = { pdf: 'PDF', typed: 'Typed' }

export const YEAR_STATUS: Record<SchoolYear['status'], Badge> = {
  upcoming: { label: 'Upcoming', tone: 'info' },
  current: { label: 'Current', tone: 'ok' },
  closed: { label: 'Closed', tone: 'neutral' },
}
/** For a filter where an empty value means the current year. */
export const yearOptions = (years: SchoolYear[]) =>
  years.map((y) => [y.status === 'current' ? '' : y.name, `${y.name} (${YEAR_STATUS[y.status].label.toLowerCase()})`] as const)

export const SUBMISSION_STATUS: Record<SubmissionStatus, Badge> = {
  submitted: { label: 'Submitted', tone: 'info' },
  reviewed: { label: 'Reviewed', tone: 'ok' },
}

export type SyncState = OutboxState | 'synced'
export const SYNC_STATUS: Record<SyncState, Badge> = {
  pending: { label: 'Pending sync', tone: 'warn' },
  syncing: { label: 'Syncing', tone: 'info' },
  synced: { label: 'Synced', tone: 'ok' },
  failed: { label: 'Sync failed', tone: 'danger' },
}

export type OfflineState = 'none' | 'downloading' | 'available' | 'update' | 'unpublished'
export const OFFLINE_STATUS: Record<OfflineState, Badge> = {
  none: { label: 'Not downloaded', tone: 'neutral' },
  downloading: { label: 'Downloading', tone: 'info' },
  available: { label: 'Available offline', tone: 'ok' },
  update: { label: 'Update available', tone: 'warn' },
  unpublished: { label: 'No longer published', tone: 'neutral' },
}

export const ACTION_LABEL: Record<string, string> = {
  las_created: 'Created a LAS',
  las_draft: 'Moved a LAS back to Draft',
  las_pending: 'Submitted a LAS for review',
  las_returned: 'Returned a LAS',
  las_published: 'Approved and published a LAS',
  las_archived: 'Archived a LAS',
  las_deleted: 'Deleted a LAS',
  submission_received: 'Submitted work',
  submission_reviewed: 'Reviewed a submission',
  submission_reopened: 'Reopened a submission',
  user_changed: 'Changed a user account',
  section_joined: 'Joined a section',
  teacher_added: 'Added a teacher',
  teacher_joined: 'Teacher account created',
  year_added: 'Added a school year',
  year_started: 'Opened a school year',
  year_deleted: 'Deleted an upcoming school year',
  terms_changed: 'Changed the term dates',
}

export function actionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action.replace(/_/g, ' ')
}

export const DISCLAIMER = 'LAS CONNECT is a school-managed learning tool. It is not an official DepEd system.'
export const SCHOOL = 'Raymundo T. Tongson National High School'
export const INACTIVE_MESSAGE = 'Your account is inactive. Please contact the school administrator.'
export const NOT_ALLOWED = 'You are not allowed to do that.'
