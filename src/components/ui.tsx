import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { friendlyError, isNetworkError } from '../lib/errors'
import type { Badge as BadgeInfo, Tone } from '../lib/labels'

const TONES: Record<Tone, string> = {
  neutral: 'bg-sunken text-muted',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
}

export function Badge({ label, tone }: BadgeInfo) {
  return <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold ${TONES[tone]}`}>{label}</span>
}

const VARIANTS = {
  primary: 'bg-brand text-brand-ink hover:brightness-110',
  sun: 'bg-gold text-[#14210f] hover:brightness-105',
  secondary: 'border-2 border-field/60 bg-surface text-ink hover:border-field hover:bg-sunken',
  danger: 'border-2 border-danger/60 bg-surface text-danger hover:bg-danger-soft',
  quiet: 'text-brand-text hover:bg-sunken',
}
export type Variant = keyof typeof VARIANTS

export function buttonClass(variant: Variant = 'primary', extra = ''): string {
  return `inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center gap-2 rounded-lg px-4 py-1.5 font-display text-base font-bold transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 ${VARIANTS[variant]} ${extra}`
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  busy?: boolean
}

export function Button({ variant, busy = false, className, disabled, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, className)} disabled={disabled || busy} aria-busy={busy} {...rest}>
      {busy && <Spinner />}
      {children}
    </button>
  )
}

export function Spinner() {
  return <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
}

interface FieldProps {
  label: string
  error?: string
  hint?: ReactNode
  optional?: boolean
  className?: string
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode
}

export function Field({ label, error, hint, optional, className = '', children }: FieldProps) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': describedBy })}
      {hint && <div id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</div>}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm font-medium text-danger">{error}</p>}
    </div>
  )
}

interface FilterSelectProps {
  label: string
  value: string
  onChange: (value: string) => void
  options: readonly (readonly [value: string, label: string])[]
}

export function FilterSelect({ label, value, onChange, options }: FilterSelectProps) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-sm font-medium text-muted">{label}</span>
      <select className="control" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
}

/** Filters most people never need, one tap away. Open from the start when one of them is in use. */
export function MoreFilters({ active, children }: { active: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(active)
  return (
    <>
      <Button variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fewer filters' : 'More filters'}</Button>
      {open && <div className="flex w-full flex-wrap items-end gap-3 [&>label]:min-w-[8rem] [&>label]:flex-1">{children}</div>}
    </>
  )
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-2">
      <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--brand))]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  )
}

export function Card({ children, className = '', as: Tag = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'li' | 'aside' }) {
  return <Tag className={`rounded-xl bg-surface p-4 ${className}`}>{children}</Tag>
}

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | LAS CONNECT`
  }, [title])
}

export function PageTitle({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  usePageTitle(title)
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold md:text-3xl">{title}</h1>
        {intro && <p className="mt-0.5 max-w-prose text-muted">{intro}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export function Section({ title, action, children, className = 'mt-7' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl">{title}</h2>{action}</div>
      {children}
    </section>
  )
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="animate-pulse rounded-2xl bg-surface p-5">
          <div className="h-5 w-2/3 rounded bg-sunken" />
          <div className="mt-3 h-4 w-1/3 rounded bg-sunken" />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-line px-4 py-6 text-center">
      <p className="font-display text-lg font-bold">{title}</p>
      {children && <div className="mt-1 text-muted">{children}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const offline = isNetworkError(error) || !navigator.onLine
  return (
    <div role="alert" className="rounded-2xl bg-surface p-5">
      <p className="font-medium">{offline ? 'This part needs an internet connection.' : friendlyError(error)}</p>
      <Button variant="secondary" className="mt-3" onClick={onRetry}>Retry</Button>
    </div>
  )
}

interface QueryLike<T> {
  data: T | undefined
  error: unknown
  isPending: boolean
  refetch: () => unknown
}

/** Loading, error and loaded states for a query. Already loaded data stays visible if a refresh fails. */
export function QueryView<T>({ query, rows, children }: { query: QueryLike<T>; rows?: number; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <SkeletonList rows={rows} />
}

export function LoadMore({ query }: { query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown } }) {
  if (!query.hasNextPage) return null
  return (
    <div className="mt-4 text-center">
      <Button variant="secondary" busy={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Load more</Button>
    </div>
  )
}

export function Tabs<T extends string>({ label, value, onChange, tabs }: {
  label: string
  value: T
  onChange: (v: T) => void
  tabs: readonly (readonly [T, string])[]
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-xl bg-sunken p-1">
      {tabs.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={`min-h-[2.75rem] rounded-lg px-4 font-display text-base font-bold ${value === v ? 'bg-surface text-ink' : 'text-muted hover:text-ink'}`}>
          {l}
        </button>
      ))}
    </div>
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={titleId}
      className={`rise max-h-[90dvh] w-full overflow-y-auto bg-surface p-5 text-ink max-sm:mb-0 max-sm:mt-auto max-sm:max-w-none max-sm:rounded-t-3xl sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === ref.current && e.detail > 0) onClose() }}>
      <div>
        <h2 id={titleId} className="mb-3 text-xl">{title}</h2>
        {children}
      </div>
    </dialog>
  )
}
