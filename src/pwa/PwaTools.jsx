import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { isPatientAppPath, openWebPanel } from './navigation.js'
import { hasPendingWrites } from './pendingWrites.js'

const PwaContext = createContext(null)

export function PwaProvider({ children }) {
  const [installEvent, setInstallEvent] = useState(null)
  const [standalone, setStandalone] = useState(() => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true)
  const [waiting, setWaiting] = useState(null)
  const [notice, setNotice] = useState('')
  const [installing, setInstalling] = useState(false)
  const applying = useRef(false)
  const dirtyForms = useRef(new WeakSet())

  useEffect(() => {
    if (!isPatientAppPath(window.location.pathname)) return
    const mode = window.matchMedia('(display-mode: standalone)')
    const changed = () => setStandalone(mode.matches || navigator.standalone === true)
    const beforeInstall = event => { event.preventDefault(); setInstallEvent(event) }
    const installed = () => { setInstallEvent(null); setNotice('Aplicativo instalado. Abra a Agenda SA pelo ícone do seu dispositivo.') }
    const dirty = event => { if (event.target.form) dirtyForms.current.add(event.target.form) }
    mode.addEventListener('change', changed)
    window.addEventListener('beforeinstallprompt', beforeInstall)
    window.addEventListener('appinstalled', installed)
    document.addEventListener('input', dirty)
    document.addEventListener('change', dirty)
    return () => {
      mode.removeEventListener('change', changed)
      window.removeEventListener('beforeinstallprompt', beforeInstall)
      window.removeEventListener('appinstalled', installed)
      document.removeEventListener('input', dirty)
      document.removeEventListener('change', dirty)
    }
  }, [])

  useEffect(() => {
    if (!isPatientAppPath(window.location.pathname) || !import.meta.env.PROD || !('serviceWorker' in navigator)) return
    let active = true
    let registration
    const found = () => {
      const worker = registration.installing
      worker?.addEventListener('statechange', () => {
        if (active && worker.state === 'installed' && navigator.serviceWorker.controller && registration.waiting) setWaiting(registration.waiting)
      })
    }
    const update = () => { if (navigator.onLine !== false) registration?.update().catch(() => {}) }
    const controller = () => { if (applying.current) window.location.reload() }
    const message = event => {
      if (event.data?.type === 'UPDATE_BLOCKED') {
        applying.current = false
        setNotice('Feche as outras janelas do aplicativo antes de atualizar.')
      }
    }
    navigator.serviceWorker.addEventListener('controllerchange', controller)
    navigator.serviceWorker.addEventListener('message', message)
    navigator.serviceWorker.register('/app/sw.js', { scope: '/app/', updateViaCache: 'none' }).then(result => {
      if (!active) return
      registration = result
      if (result.waiting) setWaiting(result.waiting)
      result.addEventListener('updatefound', found)
      found()
    }).catch(() => { if (active) setNotice('Não foi possível preparar o aplicativo para abertura sem conexão. Você pode continuar usando o sistema online.') })
    window.addEventListener('online', update)
    window.addEventListener('focus', update)
    return () => {
      active = false
      registration?.removeEventListener('updatefound', found)
      window.removeEventListener('online', update)
      window.removeEventListener('focus', update)
      navigator.serviceWorker.removeEventListener('controllerchange', controller)
      navigator.serviceWorker.removeEventListener('message', message)
    }
  }, [])

  async function install() {
    if (!installEvent || installing) return
    setInstalling(true)
    try {
      await installEvent.prompt()
      await installEvent.userChoice
      setInstallEvent(null)
    } catch { setNotice('Não foi possível abrir a instalação. Tente pelo menu do navegador.') }
    finally { setInstalling(false) }
  }

  function applyUpdate(busy) {
    if (!waiting || applying.current) return
    if (busy || hasPendingWrites()) {
      setNotice('Aguarde a operação em andamento terminar antes de atualizar o aplicativo.')
      return
    }
    const changedForm = Array.from(document.forms).some(form => dirtyForms.current.has(form))
    if (changedForm || document.querySelector('dialog[open], [role="dialog"], form fieldset:disabled, [aria-busy="true"]')) {
      setNotice('Conclua ou feche o formulário e volte ao Início antes de atualizar o aplicativo.')
      return
    }
    applying.current = true
    waiting.postMessage({ type: 'APPLY_UPDATE' })
  }

  return <PwaContext.Provider value={{ installEvent, standalone, waiting, notice, installing, install, applyUpdate }}>{children}</PwaContext.Provider>
}

export function PwaControls({ busy = false }) {
  const pwa = useContext(PwaContext)
  if (!isPatientAppPath(window.location.pathname)) return <a href="/app/" className="mb-6 inline-flex rounded-xl border border-pine/25 bg-white px-4 py-3 text-sm font-semibold text-pine hover:bg-mint">Aplicativo do paciente · Instalar</a>
  return <section aria-label="Aplicativo do paciente" className="mb-6 rounded-2xl border border-ink/15 bg-white p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="font-semibold text-pine">Agenda SA · Aplicativo do paciente</p>
      <button type="button" onClick={openWebPanel} className="rounded-lg px-3 py-2 text-pine underline">Abrir painel web</button>
    </div>
    {!pwa.standalone && (pwa.installEvent ? <button type="button" onClick={pwa.install} disabled={pwa.installing || busy} className="mt-3 rounded-xl bg-pine px-4 py-3 font-semibold text-white disabled:opacity-50">{pwa.installing ? 'Abrindo instalação…' : 'Instalar aplicativo'}</button> : <details className="mt-3 text-ink/75"><summary className="cursor-pointer font-semibold text-pine">Como instalar o aplicativo</summary><p className="mt-2 leading-relaxed">No Android ou computador, procure Instalar aplicativo no menu do navegador. No iPhone ou iPad, use Compartilhar e Adicionar à Tela de Início, quando disponível. Se a opção não aparecer, você pode continuar pelo navegador.</p></details>)}
    {pwa.waiting && <div className="mt-3 flex flex-wrap items-center gap-3"><p>Uma nova versão está disponível.</p><button type="button" disabled={busy} onClick={() => pwa.applyUpdate(busy)} className="rounded-xl bg-pine px-4 py-3 font-semibold text-white disabled:opacity-50">Atualizar aplicativo</button></div>}
    {pwa.notice && <p role="status" className="mt-3 text-ink/75">{pwa.notice}</p>}
  </section>
}

export function PatientAppOnly({ busy, error, onLogout }) {
  return <main className="grid min-h-dvh place-items-center bg-paper p-5 text-ink">
    <section className="w-full max-w-md rounded-3xl border border-ink/15 bg-white p-7 md:p-10">
      <p className="font-semibold text-pine">Agenda SA</p>
      <h1 className="mt-6 font-serif text-4xl">Aplicativo exclusivo para pacientes</h1>
      <p className="mt-4 text-sm leading-relaxed text-ink/75">Seu perfil utiliza o painel web. Abra o painel para acessar suas funcionalidades ou saia para entrar com uma conta de paciente.</p>
      {error && <p role="alert" className="mt-4 text-sm text-red-800">{error}</p>}
      <div className="mt-6 grid gap-3">
        <button type="button" onClick={openWebPanel} disabled={busy} className="rounded-xl bg-pine px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">Abrir painel web</button>
        <button type="button" onClick={onLogout} disabled={busy} className="rounded-xl border border-pine/25 px-5 py-3 text-sm font-semibold text-pine disabled:opacity-50">{busy ? 'Saindo…' : 'Sair'}</button>
      </div>
    </section>
  </main>
}
