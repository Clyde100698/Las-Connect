import { expect, it } from 'vitest'
import { actionLabel, LAS_STATUS, OFFLINE_STATUS, SUBMISSION_STATUS, SYNC_STATUS } from './labels'

const labels = (map: Record<string, { label: string }>) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, v.label]))

it('uses the agreed LAS labels', () =>
  expect(labels(LAS_STATUS)).toEqual({
    draft: 'Draft', pending: 'Pending Review', returned: 'Returned', published: 'Published', archived: 'Archived',
  }))
it('uses the agreed sync labels', () =>
  expect(labels(SYNC_STATUS)).toEqual({ pending: 'Pending sync', syncing: 'Syncing', synced: 'Synced', failed: 'Sync failed' }))
it('uses the agreed offline labels', () =>
  expect(labels(OFFLINE_STATUS)).toEqual({
    none: 'Not downloaded', downloading: 'Downloading', available: 'Available offline', update: 'Update available',
    unpublished: 'No longer published',
  }))
it('uses the agreed submission labels', () =>
  expect(labels(SUBMISSION_STATUS)).toEqual({ submitted: 'Submitted', reviewed: 'Reviewed' }))
it('falls back to readable text for unknown actions', () => expect(actionLabel('some_new_action')).toBe('some new action'))
