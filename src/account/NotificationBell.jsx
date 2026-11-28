import React, { useEffect, useId, useState } from 'react'
import { getUnreadNotificationCount } from '../api.jsx'

export default function NotificationBell({ open, onOpen }) {
  const [count, setCount] = useState(null)
  const [error, setError] = useState(false)
  const description = useId()
  useEffect(() => {
    let active = true
    let pending = false
    let again = false
    async function refresh() {
      if (document.hidden || !active) return
      if (pending) { again = true; return }
      pending = true
      try {
        const total = await getUnreadNotificationCount()
        if (!Number.isSafeInteger(total) || total < 0) throw new Error('Contagem inválida.')
        if (active) { setCount(total); setError(false) }
      } catch {
        if (active) setError(true)
      } finally {
        pending = false
        if (again) { again = false; refresh() }
      }
    }
    refresh()
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    window.addEventListener('notifications-updated', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('notifications-updated', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const summary = error ? 'Não foi possível atualizar a contagem de notificações.'
    : count == null ? 'Carregando notificações.'
      : count === 0 ? 'Nenhuma notificação não lida.' : `${count} ${count === 1 ? 'notificação não lida' : 'notificações não lidas'}.`
  return <>
    <button type="button" onClick={onOpen} aria-label="Abrir caixa de entrada de notificações" aria-describedby={description} title={summary} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'notifications-inbox' : undefined} className="relative rounded-xl border border-white/30 p-2.5 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </svg>
      {count > 0 && <span aria-hidden="true" className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-pine">{count > 99 ? '99+' : count}</span>}
    </button>
    <span id={description} className="sr-only" aria-live="polite">{summary}</span>
  </>
}
