import type { ActivityEntry } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import { actionLabel, ROLE_LABEL } from '../../lib/labels'
import type { Role } from '../../lib/types'

function detail({ action, meta }: ActivityEntry): string | null {
  if (action === 'las_returned' && typeof meta.comment === 'string') return `Comment: ${meta.comment}`
  if (action === 'user_changed') {
    const role = ROLE_LABEL[meta.role as Role] ?? String(meta.role)
    return `Now: ${role}, ${meta.active ? 'active' : 'inactive'}`
  }
  return null
}

export function ActivityList({ rows }: { rows: ActivityEntry[] }) {
  return (
    <ul className="divide-y divide-line rounded-2xl bg-surface">
      {rows.map((r) => {
        const more = detail(r)
        return (
          <li key={r.id} className="px-5 py-3">
            <p><span className="font-semibold">{r.actorName}</span>: {actionLabel(r.action)}</p>
            {r.target && <p className="text-muted">{r.target}</p>}
            {more && <p className="text-sm text-muted">{more}</p>}
            <p className="text-sm text-muted">{formatDateTime(r.created_at)}</p>
          </li>
        )
      })}
    </ul>
  )
}
