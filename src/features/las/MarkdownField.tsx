import { lazy, Suspense, useRef } from 'react'
import { Field } from '../../components/ui'

const Markdown = lazy(() => import('../../components/Markdown'))

interface Snippet {
  label: string
  /** Text around the selection; `sample` is used when nothing is selected. */
  before: string
  sample: string
  after: string
  /** Must start on its own line. */
  line?: boolean
}

const SNIPPETS: Snippet[] = [
  { label: 'Heading', before: '## ', sample: 'Heading', after: '', line: true },
  { label: 'Bold', before: '**', sample: 'bold text', after: '**' },
  { label: 'Bullet list', before: '- ', sample: 'First item', after: '\n- Second item', line: true },
  { label: 'Numbered list', before: '1. ', sample: 'First step', after: '\n2. Second step', line: true },
  { label: 'Inline math', before: '$', sample: 'x^2', after: '$' },
  { label: 'Fraction', before: '$\\frac{', sample: 'a', after: '}{b}$' },
  { label: 'Square root', before: '$\\sqrt{', sample: 'x', after: '}$' },
  { label: 'Pi', before: '$\\pi$', sample: '', after: '' },
  { label: 'Block math', before: '$$\n', sample: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', after: '\n$$', line: true },
]

const EXAMPLES = ['$x^2 + 3x - 4 = 0$', '$\\frac{3}{4} + \\frac{1}{2}$', '$\\sqrt{25} = 5$', '$A = \\pi r^2$']

export function MarkdownField({ value, error, onChange }: { value: string; error?: string; onChange: (text: string) => void }) {
  const area = useRef<HTMLTextAreaElement>(null)
  // The sample text selected by the last insert, and where that snippet ends.
  const last = useRef<{ from: number; to: number; end: number } | null>(null)

  const insert = ({ before, sample, after, line }: Snippet) => {
    const el = area.current
    let start = el?.selectionStart ?? value.length
    let end = el?.selectionEnd ?? value.length
    // Tapping a second button right away adds the next snippet after the first one, not inside it.
    if (last.current && start === last.current.from && end === last.current.to) start = end = last.current.end
    const lead = line && start > 0 && !value.slice(0, start).endsWith('\n\n') ? (value[start - 1] === '\n' ? '\n' : '\n\n') : ''
    const selected = value.slice(start, end)
    const middle = selected || sample
    const tail = line ? '\n' : ''
    onChange(value.slice(0, start) + lead + before + middle + after + tail + value.slice(end))
    const from = start + lead.length + before.length
    const to = from + middle.length
    last.current = selected ? null : { from, to, end: to + after.length + tail.length }
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(from, to)
    })
  }

  return (
    <>
      <div role="toolbar" aria-label="Insert" className="flex flex-wrap gap-2">
        {SNIPPETS.map((s) => (
          <button key={s.label} type="button" onClick={() => insert(s)} className="min-h-[2.75rem] rounded-lg border border-line bg-sunken px-3 font-medium hover:border-field">
            {s.label}
          </button>
        ))}
      </div>
      <Field label="Lesson" error={error}>
        {(p) => <textarea {...p} ref={area} className="control font-mono" rows={16} value={value} onChange={(e) => { last.current = null; onChange(e.target.value) }} />}
      </Field>
      <details className="rounded-lg border border-line p-3">
        <summary className="min-h-[1.75rem] cursor-pointer font-medium">How to write math</summary>
        <p className="mt-2">Put math between dollar signs. Use two dollar signs on their own lines for math in the center. To write a plain dollar sign, type <code>\$</code>.</p>
        <table className="mt-3 w-full text-left">
          <thead><tr><th className="pb-2">You type</th><th className="pb-2">Learners see</th></tr></thead>
          <tbody>
            {EXAMPLES.map((ex) => (
              <tr key={ex} className="border-t border-line">
                <td className="py-2 pr-3"><code>{ex}</code></td>
                <td className="py-2"><Suspense fallback="Loading"><Markdown text={ex} /></Suspense></td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
