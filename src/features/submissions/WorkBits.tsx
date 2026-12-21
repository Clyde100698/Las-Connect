import { Badge } from '../../components/ui'
import { SUBMISSION_STATUS } from '../../lib/labels'
import type { Submission } from '../../lib/types'
import { isAllowedVideoUrl } from '../../lib/validators'

/** A link only if it passes the same rule as the server, otherwise plain text. Never embedded. */
export function VideoLink({ url, label }: { url: string; label: string }) {
  if (!isAllowedVideoUrl(url)) return <span>{url}</span>
  return <a className="link inline-flex min-h-[2.75rem] items-center" href={url} target="_blank" rel="noopener noreferrer">{label}</a>
}

export function WorkBadges({ work }: { work: Pick<Submission, 'is_late' | 'status'> }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {work.is_late && <Badge label="Late" tone="danger" />}
      <Badge {...SUBMISSION_STATUS[work.status]} />
    </span>
  )
}

export function ScoreAndFeedback({ work }: { work: Pick<Submission, 'status' | 'score' | 'feedback'> }) {
  if (work.status !== 'reviewed') return null
  return (
    <div className="rounded-xl bg-ok-soft p-3">
      <p className="font-display font-bold text-ok">
        {work.score === null ? 'Reviewed, not scored' : <><span className="text-2xl font-black tabular-nums">{work.score}</span> / 100</>}
      </p>
      {work.feedback && <p className="mt-1 whitespace-pre-wrap">{work.feedback}</p>}
    </div>
  )
}
