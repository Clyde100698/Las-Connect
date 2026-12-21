import { useQuery } from '@tanstack/react-query'
import { SubjectName } from '../../components/Cloth'
import { Badge, Checkbox, EmptyState, FilterSelect, LoadMore, MoreFilters, PageTitle, QueryView } from '../../components/ui'
import { listLas, myBands, myLearning, type LasFilter } from '../../lib/api'
import { gradeLabel, GRADES, LAS_STATUS, LAS_STATUSES, OFFLINE_STATUS } from '../../lib/labels'
import { useOnline } from '../../lib/online'
import type { DownloadRecord, Grade, LasKind, LasStatus, LasSummary } from '../../lib/types'
import { useDebounced } from '../../lib/useDebounced'
import { useFilters } from '../../lib/useFilters'
import { usePaged } from '../../lib/usePaged'
import { useSubjects } from '../../lib/useSubjects'
import { useUser } from '../auth/AuthProvider'
import { LasCard, OfflineControls } from '../las/LasBits'
import { useOffline } from '../offline/OfflineProvider'

const ANY = ['', 'All'] as const
const numbers = (n: number, label: string) => Array.from({ length: n }, (_, i) => [String(i + 1), `${label} ${i + 1}`] as const)

function matches(las: LasSummary, f: LasFilter): boolean {
  const text = f.search?.toLowerCase()
  return (
    (!text || las.title.toLowerCase().includes(text) || las.competency.toLowerCase().includes(text)) &&
    (!f.subjectId || las.subject_id === f.subjectId) && (!f.grade || las.grade === f.grade) && (!f.term || las.term === f.term) &&
    (!f.week || las.week === f.week) && (!f.kind || las.kind === f.kind) && (!f.status || las.status === f.status)
  )
}

export default function LibraryPage() {
  const user = useUser()
  const online = useOnline()
  const offline = useOffline()
  const { subjects } = useSubjects()
  const staff = user.role !== 'learner'
  const { get, set, clear, any } = useFilters()
  const mine = useQuery({ queryKey: ['submissions', 'learning'], queryFn: myLearning, enabled: !staff })
  const bands = useQuery({ queryKey: ['submissions', 'bands'], queryFn: () => myBands(user.id), enabled: !staff })
  const sent = new Set((bands.data ?? []).map((b) => b.las_id))

  const search = useDebounced(get('q').trim())
  const filter: LasFilter = {
    search: search || undefined,
    subjectId: get('subject') || undefined,
    grade: staff ? ((Number(get('grade')) || undefined) as Grade | undefined) : undefined,
    term: Number(get('term')) || undefined,
    week: Number(get('week')) || undefined,
    kind: (get('type') || undefined) as LasKind | undefined,
    status: staff ? ((get('status') || undefined) as LasStatus | undefined) : undefined,
  }
  const savedOnly = get('saved') === '1' || !online
  const query = usePaged(['las-list', 'library', filter], (page) => listLas(filter, page), !savedOnly)

  const chips = staff
    ? subjects.filter((s) => s.active && (!filter.grade || s.grades.includes(filter.grade))).map((s) => ({ ...s, subject_id: s.id }))
    : (mine.data ?? [])

  const list = (items: LasSummary[]) =>
    items.length === 0 ? (
      <EmptyState title={any ? 'Nothing matches.' : 'No lessons here yet.'}>
        {any && <button type="button" className="link min-h-[2.75rem]" onClick={clear}>Clear search and filters</button>}
      </EmptyState>
    ) : (
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((las) => (
          <LasCard key={las.id} las={las}
            badge={staff ? <Badge {...LAS_STATUS[las.status]} /> : sent.has(las.id) ? <Badge label="Sent" tone="ok" /> : undefined}>
            <OfflineControls id={las.id} published={las.status === 'published'} />
          </LasCard>
        ))}
      </ul>
    )

  return (
    <>
      <PageTitle title="Library" />
      <label className="block">
        <span className="sr-only">Search title or competency</span>
        <input type="search" className="control" placeholder="Search title or competency" value={get('q')} onChange={(e) => set({ q: e.target.value })} />
      </label>

      {(chips.length > 0 || online) && (
        <div role="group" aria-label="Subject" className="-mx-4 mt-2 flex min-h-[3.25rem] gap-1.5 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {[{ subject_id: '', name: 'All subjects', short: 'All subjects', color: '' }, ...chips].map((c) => {
            const on = get('subject') === c.subject_id
            return (
              <button key={c.subject_id} type="button" aria-pressed={on} title={c.name} onClick={() => set({ subject: c.subject_id })}
                className={`min-h-[2.75rem] shrink-0 whitespace-nowrap rounded-lg px-3 font-display font-semibold ${on ? 'bg-brand text-brand-ink' : 'bg-surface hover:bg-brand-soft'}`}>
                {c.subject_id ? <SubjectName subject={c} /> : c.name}
              </button>
            )
          })}
        </div>
      )}

      <div className="mb-5 mt-2 flex flex-wrap items-end gap-3 [&>label]:min-w-[8rem] [&>label]:flex-1">
        {staff && <FilterSelect label="Grade" value={get('grade')} onChange={(v) => set({ grade: v })} options={[ANY, ...GRADES.map((g) => [String(g), gradeLabel(g)] as const)]} />}
        <FilterSelect label="Term" value={get('term')} onChange={(v) => set({ term: v })} options={[ANY, ...numbers(3, 'Term')]} />
        <Checkbox label={OFFLINE_STATUS.available.label} checked={get('saved') === '1'} onChange={(v) => set({ saved: v ? '1' : '' })} />
        <MoreFilters active={['week', 'type', 'status'].some((k) => get(k) !== '')}>
        <FilterSelect label="Week" value={get('week')} onChange={(v) => set({ week: v })} options={[ANY, ...numbers(20, 'Week')]} />
        <FilterSelect label="Type" value={get('type')} onChange={(v) => set({ type: v })} options={[ANY, ['pdf', 'PDF'], ['typed', 'Typed']]} />
        {staff && <FilterSelect label="Status" value={get('status')} onChange={(v) => set({ status: v })} options={[ANY, ...LAS_STATUSES.map((s) => [s, LAS_STATUS[s].label] as const)]} />}
        </MoreFilters>
      </div>

      {!online && <p className="mb-4 font-semibold">Showing only what is saved on this device.</p>}
      {savedOnly ? (
        <QueryView query={{ data: offline.downloads, error: offline.error, isPending: !offline.downloads, refetch: offline.refetch }}>
          {(saved: DownloadRecord[]) => list(saved.map((d) => d.las).filter((l) => matches(l, filter)))}
        </QueryView>
      ) : (
        <QueryView query={query} rows={4}>{(items) => <>{list(items)}<LoadMore query={query} /></>}</QueryView>
      )}
    </>
  )
}
