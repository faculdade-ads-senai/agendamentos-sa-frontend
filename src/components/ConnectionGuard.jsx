import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

function OfflineDialog({ onCheck, checking, error }) {
  const dialog = useRef(null)
  const titleId = useId()
  const descriptionId = useId()
  const [checked, setChecked] = useState(false)

  useLayoutEffect(() => {
    const element = dialog.current
    const previous = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // The top layer also blocks controls rendered through portals by existing modals.
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = overflow
      queueMicrotask(() => { if (previous?.isConnected) previous.focus() })
    }
  }, [])

  return createPortal(
    <dialog ref={dialog} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={event => event.preventDefault()}
      onKeyDown={event => {
        event.stopPropagation()
        if (event.key === 'Tab') {
          event.preventDefault()
          event.currentTarget.querySelector('button').focus()
        }
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto border-0 bg-paper p-5 text-ink outline-none backdrop:bg-paper">
      <div className="flex min-h-full items-center justify-center py-8">
        <section className="w-full max-w-md rounded-3xl border border-ink/15 bg-white p-7 shadow-sm md:p-10">
          <p className="flex items-center gap-3 font-semibold text-pine"><span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-mint text-2xl">+</span>Agenda SA</p>
          <svg aria-hidden="true" className="mt-9 size-12 text-pine" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="m3 3 18 18M9.5 9.5a9 9 0 0 1 8.9 2M5.6 11.5a9 9 0 0 1 1.2-.8M2 8a15 15 0 0 1 2.5-1.7M8.2 4.5A15 15 0 0 1 22 8M8.5 15a5 5 0 0 1 7 0M12 19h.01" />
          </svg>
          <h1 id={titleId} className="mt-5 font-serif text-4xl">{error ? 'Não foi possível retomar o acesso' : 'Sem conexão com a internet'}</h1>
          <p id={descriptionId} className="mt-4 text-sm leading-relaxed text-ink/75">{error || 'Conecte-se ao Wi-Fi ou aos dados móveis para continuar. O acesso será liberado quando o navegador detectar a conexão.'}</p>
          <p className="mt-4 text-sm leading-relaxed text-ink/75">Se uma alteração estava em andamento, confira o histórico ao voltar antes de tentar novamente.</p>
          <button type="button" autoFocus aria-disabled={checking} onClick={() => { if (!checking) { setChecked(true); onCheck() } }} className="mt-7 w-full rounded-xl bg-pine px-5 py-3.5 text-sm font-semibold text-white hover:bg-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pine aria-disabled:opacity-50">{checking ? 'Verificando acesso…' : 'Verificar conexão'}</button>
          {checked && !checking && !error && <p role="status" className="mt-4 text-sm text-ink/75">O navegador ainda informa falta de conexão.</p>}
        </section>
      </div>
    </dialog>, document.body,
  )
}

export default function ConnectionGuard({ children, onReconnect }) {
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const [started, setStarted] = useState(online)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const connection = useRef(online)
  const pending = useRef(false)
  const version = useRef(0)

  const check = useCallback(async () => {
    const connected = navigator.onLine !== false
    if (!connected) {
      version.current += 1
      connection.current = false
      setOnline(false)
      setError('')
      return
    }
    if (pending.current) return
    if (!connection.current && onReconnect) {
      const currentVersion = version.current
      pending.current = true
      setChecking(true)
      setError('')
      try { await onReconnect() }
      catch {
        if (currentVersion === version.current) setError('A conexão voltou, mas o servidor está indisponível. Tente verificar o acesso novamente.')
        return
      } finally { pending.current = false; setChecking(false) }
      if (currentVersion !== version.current || navigator.onLine === false) return
    }
    connection.current = true
    setOnline(true)
    setStarted(true)
  }, [onReconnect])

  useEffect(() => {
    check()
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [check])

  return <>
    <div inert={!online}>{started && children}</div>
    {!online && <OfflineDialog onCheck={check} checking={checking} error={error} />}
  </>
}
