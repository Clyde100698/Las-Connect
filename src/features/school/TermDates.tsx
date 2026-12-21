import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useFeedback } from '../../components/feedback'
import { Button, Field, Modal, QueryView } from '../../components/ui'
import { listTerms, setTerms } from '../../lib/api'
import { formatDay } from '../../lib/dates'
import { friendlyError } from '../../lib/errors'
import type { Term } from '../../lib/types'

/** The start and end of each term. They decide which term the app opens on. */
export function TermDates({ year }: { year: string }) {
  const query = useQuery({ queryKey: ['terms'], queryFn: listTerms, staleTime: 600_000 })
  const [editing, setEditing] = useState(false)
  return (
    <QueryView query={query} rows={1}>
      {(all) => {
        const terms = all.filter((t) => t.school_year === year).sort((a, b) => a.term - b.term)
        return (
          <div className="mt-2">
            {terms.length === 0 ? <p className="font-semibold text-warn">No term dates yet.</p> : (
              <ul className="grid gap-x-6 sm:grid-cols-3">
                {terms.map((t) => <li key={t.term}><span className="font-semibold">Term {t.term}</span><span className="text-sm text-muted sm:block"> {formatDay(t.starts_on)} to {formatDay(t.ends_on)}</span></li>)}
              </ul>
            )}
            <button type="button" className="link min-h-[2.75rem]" onClick={() => setEditing(true)}>{terms.length ? 'Change' : 'Set'} term dates<span className="sr-only"> of {year}</span></button>
            {editing && <DatesForm year={year} terms={terms} onClose={() => setEditing(false)} />}
          </div>
        )
      }}
    </QueryView>
  )
}

function DatesForm({ year, terms, onClose }: { year: string; terms: Term[]; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { toast } = useFeedback()
  const [dates, setDates] = useState(() => [1, 2, 3].flatMap((n) => {
    const t = terms.find((x) => x.term === n)
    return [t?.starts_on ?? '', t?.ends_on ?? '']
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const problem = dates.some((d) => !d) ? 'Fill in all six dates.'
      : dates.some((d, i) => i > 0 && d <= dates[i - 1]) ? 'Each date must come after the one before it.' : ''
    setError(problem)
    if (problem) return
    setBusy(true)
    try {
      await setTerms(year, dates)
      await queryClient.invalidateQueries({ queryKey: ['terms'] })
      toast('Term dates saved')
      onClose()
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }
  const field = (i: number, label: string) => (
    <Field label={label}>
      {(p) => <input {...p} type="date" className="control" value={dates[i]} onChange={(e) => setDates(dates.map((d, n) => (n === i ? e.target.value : d)))} />}
    </Field>
  )
  return (
    <Modal title={`Term dates of ${year}`} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} noValidate className="space-y-3">
        <p className="text-sm text-muted">Follow the school calendar. Home shows the current term, and class records open on it.</p>
        {[1, 2, 3].map((n) => (
          <div key={n} className="grid grid-cols-2 gap-3">
            {field(n * 2 - 2, `Term ${n} starts`)}
            {field(n * 2 - 1, `Term ${n} ends`)}
          </div>
        ))}
        {error && <p role="alert" className="font-medium text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  )
}
