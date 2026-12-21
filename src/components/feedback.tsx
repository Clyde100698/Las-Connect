import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Modal } from './ui'

type ToastTone = 'ok' | 'error'
interface Toast { id: number; text: string; tone: ToastTone }
interface ConfirmOptions { title: string; body: ReactNode; confirm: string; danger?: boolean }

interface Feedback {
  toast: (text: string, tone?: ToastTone) => void
  confirm: (options: ConfirmOptions) => Promise<boolean>
}

const FeedbackContext = createContext<Feedback | null>(null)

export function useFeedback(): Feedback {
  const value = useContext(FeedbackContext)
  if (!value) throw new Error('useFeedback must be used inside FeedbackProvider')
  return value
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null)
  const nextId = useRef(0)

  const toast = useCallback((text: string, tone: ToastTone = 'ok') => {
    const id = ++nextId.current
    setToasts((all) => [...all.slice(-2), { id, text, tone }])
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), tone === 'error' ? 7000 : 4000)
  }, [])

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setDialog({ ...options, resolve })),
    [],
  )

  const answer = (ok: boolean) => {
    dialog?.resolve(ok)
    setDialog(null)
  }

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm])
  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {dialog && (
        <Modal title={dialog.title} onClose={() => answer(false)}>
          <div className="text-muted">{dialog.body}</div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => answer(false)}>Cancel</Button>
            <Button variant={dialog.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>{dialog.confirm}</Button>
          </div>
        </Modal>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
        {toasts.map((t) => (
          <p key={t.id} className={`pointer-events-auto rise max-w-md rounded-xl px-5 py-3 font-semibold shadow-xl ${t.tone === 'ok' ? 'bg-brand text-brand-ink' : 'bg-danger-soft text-danger ring-1 ring-danger'}`}>
            {t.text}
          </p>
        ))}
      </div>
    </FeedbackContext.Provider>
  )
}
