import { useQuery } from '@tanstack/react-query'
import { useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useUser } from '../features/auth/AuthProvider'
import { useHeadedSubjects } from '../features/auth/useIsHead'
import { listLas, listSections } from '../lib/api'
import { gradeLabel } from '../lib/labels'
import { sectionName } from '../lib/school'
import { useDebounced } from '../lib/useDebounced'
import { navFor } from '../routes/nav'
import { SubjectName } from './Cloth'
import { Modal } from './ui'

/** Jump to any screen, LAS or section. Opens from Search or Ctrl+K. */
export function Finder({ onClose }: { onClose: () => void }) {
  const user = useUser()
  const navigate = useNavigate()
  const isHead = useHeadedSubjects().length > 0
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const search = useDebounced(text.trim(), 200)
  const needle = text.trim().toLowerCase()
  const las = useQuery({ queryKey: ['las-list', 'find', search], queryFn: () => listLas({ search }, 0, 8), enabled: search.length > 1, placeholderData: (old) => old })
  const sections = useQuery({ queryKey: ['sections'], queryFn: listSections, enabled: user.role === 'admin' })

  const results = [
    ...navFor(user.role, isHead).filter((i) => i.label.toLowerCase().includes(needle)).map((i) => ({
      key: i.to, to: i.to, title: i.label, detail: <span className="text-muted">Screen</span>,
    })),
    ...(needle.length > 1 ? (sections.data ?? []).filter((s) => sectionName(s).toLowerCase().includes(needle)).slice(0, 5) : []).map((s) => ({
      key: s.id, to: `/school/sections/${s.id}`, title: sectionName(s), detail: <span className="text-muted">Section</span>,
    })),
    ...(needle.length > 1 ? (las.data ?? []) : []).map((l) => ({
      key: l.id, to: `/las/${l.id}`, title: l.title, detail: <span className="flex gap-3 text-muted"><SubjectName subject={l.subject} />{gradeLabel(l.grade)}</span>,
    })),
  ]
  const index = Math.min(active, results.length - 1)
  const open = (to: string) => {
    onClose()
    navigate(to)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(Math.max(0, Math.min(results.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1))))
    } else if (e.key === 'Enter' && results[index]) {
      e.preventDefault()
      open(results[index].to)
    }
  }

  return (
    <Modal title="Find anything" onClose={onClose}>
      <input type="search" autoFocus className="control" role="combobox" aria-expanded aria-controls="finder-list" aria-label="Find a lesson or screen"
        aria-activedescendant={results[index] ? `finder-${index}` : undefined}
        placeholder="Lesson title, competency or screen" value={text} onChange={(e) => { setText(e.target.value); setActive(0) }} onKeyDown={onKey} />
      <ul id="finder-list" role="listbox" aria-label="Results" className="mt-3 max-h-[50dvh] overflow-y-auto">
        {results.map((r, i) => (
          <li key={r.key} id={`finder-${i}`} role="option" aria-selected={i === index} onClick={() => open(r.to)} onMouseMove={() => setActive(i)}
            className={`flex min-h-[3.25rem] cursor-pointer flex-wrap items-center justify-between gap-x-4 rounded-xl px-3 py-2 ${i === index ? 'bg-brand-soft' : ''}`}>
            <span className="font-semibold">{r.title}</span><span className="text-sm">{r.detail}</span>
          </li>
        ))}
      </ul>
      {results.length === 0 && !las.isFetching && <p className="py-6 text-center text-muted">Nothing matches "{text}".</p>}
    </Modal>
  )
}
