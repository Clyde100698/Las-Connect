import type { ReactNode } from 'react'
import { gradeLabel } from '../lib/labels'
import type { SubjectTag } from '../lib/types'
import { dyeOf, weave } from '../lib/weave'

/** A piece of subject cloth with a sewn label. */
export function Cover({ subject, seed, children, className = '', transition }: {
  subject: SubjectTag | null
  seed: string
  children?: ReactNode
  className?: string
  /** Lets the cover glide between the library and the lesson. Must be unique on the page. */
  transition?: string
}) {
  return (
    <div className={`relative overflow-hidden ${className}`}
      style={{ backgroundColor: dyeOf(subject?.color).base, backgroundImage: weave(subject?.color, seed), viewTransitionName: transition }}>
      {children}
    </div>
  )
}

export function FabricLabel({ subject, children, className = '' }: { subject: SubjectTag | null; children: ReactNode; className?: string }) {
  return (
    <div className={`stitched rounded-md px-3.5 py-2 text-white ${className}`} style={{ backgroundColor: dyeOf(subject?.color).base }}>{children}</div>
  )
}

export function LasLabel({ las }: { las: { subject: SubjectTag | null; grade: number; term: number; week: number | null } }) {
  return (
    <FabricLabel subject={las.subject} className="w-fit max-w-full">
      <p className="font-display text-base font-bold leading-tight">{las.subject?.short ?? 'LAS'}</p>
      <p className="text-sm leading-tight">{gradeLabel(las.grade)}, Term {las.term}{las.week !== null && `, Week ${las.week}`}</p>
    </FabricLabel>
  )
}

/** Small colour chip plus the subject name. The name is always there, so colour is never the only cue. */
export function SubjectName({ subject, full = false }: { subject: SubjectTag | null; full?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-[3px]" style={{ backgroundColor: dyeOf(subject?.color).base, backgroundImage: weave(subject?.color, 'chip'), backgroundSize: '28px' }} />
      {subject ? (full ? subject.name : subject.short) : 'No subject'}
    </span>
  )
}

export interface Band { id: string; color: string }

/**
 * The learner's cloth: one band for each sheet they sent, in the colour of its subject.
 * The rest of the loom shows bare threads. The newest band is woven in when `fresh` is its id.
 */
export function Loom({ bands, total, fresh, className = 'h-28' }: { bands: Band[]; total: number; fresh?: string; className?: string }) {
  const done = bands.length
  const all = Math.max(total, done, 1)
  const shown = bands.slice(-28)
  const width = done === 0 ? 0 : Math.max(6, (done / all) * 100)
  return (
    <div role="img" aria-label={`${done} of ${all} sheets sent`} className={`warp relative flex overflow-hidden rounded-lg ${className}`}>
      <div className="flex h-full" style={{ width: `${width}%` }}>
        {shown.map((b) => (
          <div key={b.id} className={`h-full min-w-0 flex-1 ${b.id === fresh ? 'weave-in' : ''}`}
            style={{ backgroundColor: dyeOf(b.color).base, backgroundImage: weave(b.color, b.id) }} />
        ))}
      </div>
      {done < all && <div aria-hidden="true" className="h-full w-1.5 shrink-0 bg-gold" />}
    </div>
  )
}

/** A woven progress bar with its numbers. */
export function WovenBar({ value, total, color, label }: { value: number; total: number; color?: string; label: string }) {
  const pct = total > 0 ? Math.min(100, (value / total) * 100) : 0
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} className="h-2 overflow-hidden rounded-full bg-sunken">
      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: dyeOf(color).base, backgroundImage: weave(color, 'bar'), backgroundSize: '64px' }} />
    </div>
  )
}
