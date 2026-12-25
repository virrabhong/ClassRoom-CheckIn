import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { errorText } from '../lib/errors'
import { Icon } from './icons'

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className={wide ? 'modal wide' : 'modal'} aria-label={title} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose() } }}>
      <div className="modal-head">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" aria-label="ปิด" onClick={onClose}><Icon name="close" /></button>
      </div>
      {children}
    </dialog>
  )
}

/** Loads on mount and when deps change; keeps the old data on screen while reloading. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, set] = useState<{ data?: T; error?: string }>({})
  const run = useRef(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => {
    const id = ++run.current
    try { const data = await fn(); if (id === run.current) set({ data }) }
    catch (e) { if (id === run.current) set((s) => ({ ...s, error: errorText(e) })) }
  }, deps)
  useEffect(() => { set({}); reload(); return () => { run.current++ } }, [reload])
  return { ...state, reload }
}

/** Runs one action at a time, with its error as text. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)
  const act = async (fn: () => Promise<unknown>) => {
    if (lock.current) return false
    lock.current = true; setBusy(true); setError(null)
    try { await fn(); return true }
    catch (e) { setError(errorText(e)); return false }
    finally { lock.current = false; setBusy(false) }
  }
  return { busy, error, setError, act }
}

export const ErrorLine = ({ text }: { text?: string | null }) => text ? <p className="error" role="alert">{text}</p> : null

export function Loading({ error, retry }: { error?: string; retry: () => void }) {
  return error
    ? <div className="empty"><ErrorLine text={error} /><button className="btn" onClick={retry}>ลองใหม่</button></div>
    : <p className="empty" role="status">กำลังโหลด…</p>
}

export function Confirm({ title, children, yes, danger, onYes, onClose }: {
  title: string; children: ReactNode; yes: string; danger?: boolean; onYes: () => Promise<unknown>; onClose: () => void
}) {
  const { busy, error, act } = useAction()
  return (
    <Modal title={title} onClose={onClose}>
      <div className="stack">
        <p>{children}</p>
        <ErrorLine text={error} />
        <div className="actions">
          <button className="btn" onClick={onClose}>ยกเลิก</button>
          <button className={danger ? 'btn danger' : 'btn primary'} disabled={busy} onClick={async () => { if (await act(onYes)) onClose() }}>{yes}</button>
        </div>
      </div>
    </Modal>
  )
}
