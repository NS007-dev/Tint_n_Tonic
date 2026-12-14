import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, CircleAlert } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'

/**
 * App-wide confirm dialogs and toasts.
 * `const ok = await confirm({...})` — used for every destructive action.
 */

interface ConfirmOptions {
  title: string
  message: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'default'
}

interface Toast {
  id: number
  message: string
  tone: 'success' | 'error'
}

interface FeedbackApi {
  confirm: (opts: ConfirmOptions) => Promise<boolean>
  toast: (message: string, tone?: Toast['tone']) => void
}

const Ctx = createContext<FeedbackApi | null>(null)

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const confirm = useCallback(
    (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...opts, resolve })),
    [],
  )

  const toast = useCallback((message: string, tone: Toast['tone'] = 'success') => {
    const id = nextId.current++
    setToasts((t) => [...t, { id, message, tone }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 6000 : 3200)
  }, [])

  const settle = (v: boolean) => {
    pending?.resolve(v)
    setPending(null)
  }

  return (
    <Ctx.Provider value={{ confirm, toast }}>
      {children}
      <Modal
        open={!!pending}
        onClose={() => settle(false)}
        title={pending?.title ?? ''}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => settle(false)}>
              {pending?.cancelLabel ?? 'Cancel'}
            </Button>
            <Button variant={pending?.tone === 'danger' ? 'danger' : 'primary'} onClick={() => settle(true)} data-autofocus>
              {pending?.confirmLabel ?? 'Confirm'}
            </Button>
          </>
        }
      >
        <div className="text-[0.95rem] leading-relaxed text-ink-soft">{pending?.message}</div>
      </Modal>
      {createPortal(
        <div
          className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6"
          role="status"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex max-w-md animate-fade-up items-center gap-2.5 rounded-lg border border-[#1f1a2e] px-4 py-2.5 text-sm font-medium shadow-[var(--shadow-soft)] ${
                t.tone === 'error' ? 'bg-[#b0102c] text-white' : 'bg-[#ffe27a] text-[#1f1a2e]'
              }`}
            >
              {t.tone === 'error' ? <CircleAlert size={16} /> : <Check size={16} />}
              {t.message}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </Ctx.Provider>
  )
}

export function useFeedback(): FeedbackApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('useFeedback must be used inside <FeedbackProvider>')
  return v
}
