import React, { useEffect, useState } from 'react'
import { connectGoogleAgenda, disconnectGoogleAgenda, getGoogleAgendaStatus, retryGoogleAgenda } from '../api.jsx'
import { Feedback, buttonClass, secondaryClass } from '../components/Form.jsx'
import useResource from '../components/useResource.js'
import { googleAgendaMessage } from './googleAgendaMessages.js'

export default function GoogleAgenda() {
  const { data: status, loading, error: loadError, reload } = useResource(getGoogleAgendaStatus)
  const [returnCode] = useState(() => new URL(window.location.href).searchParams.get('google_agenda'))
  const [error, setError] = useState(() => returnCode !== 'conectado' ? googleAgendaMessage(returnCode) : '')
  const [notice, setNotice] = useState(() => returnCode === 'conectado' ? googleAgendaMessage(returnCode) : '')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('google_agenda') && url.hash !== '#/integracoes/google-agenda') return
    url.searchParams.delete('google_agenda')
    url.hash = '/agenda'
    window.history.replaceState(null, '', url)
    window.dispatchEvent(new Event('hashchange'))
  }, [])

  async function run(action, message) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try { await action(); setNotice(message) }
    catch (problem) { setError(problem.status === 503 ? 'Google Agenda ocupado. Aguarde e consulte o estado antes de tentar novamente.' : problem.message) }
    finally { setBusy(false); reload() }
  }

  return <section aria-labelledby="google-agenda-title" className="mb-8 rounded-2xl border border-ink/15 bg-white p-5 md:p-6">
    <h2 id="google-agenda-title" className="font-serif text-2xl">Google Agenda</h2>
    <p className="mt-2 max-w-3xl text-sm text-ink/70">Conecte a mesma conta Google usada na Agenda SA para receber suas consultas no calendário.</p>
    <Feedback error={error || loadError} notice={notice} />
    {loading ? <p role="status" className="mt-4 text-sm">Consultando conexão…</p> : status && <>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink/70">
        <span className="font-semibold text-pine">{status.conectado ? 'Conectado' : 'Desconectado'}</span>
        <span>{status.sincronizacaoAtiva ? 'Sincronização ativa' : 'Sincronização inativa'}</span>
        <span>Falhas: {status.falhas}</span>
      </div>
      {!status.disponivel && <p role="status" className="mt-3 text-sm text-ink/70">Google Agenda indisponível no momento.</p>}
      {status.requerReconexao && <p role="status" className="mt-3 text-sm text-ink/70">Sua autorização precisa ser renovada. Conecte novamente.</p>}
    </>}
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <button disabled={busy || loading || !status?.disponivel || (status.conectado && !status.requerReconexao)} className={buttonClass} onClick={() => {
        try { connectGoogleAgenda() } catch (problem) { setError(problem.message) }
      }}>Conectar com o Google Agenda</button>
      <button className={secondaryClass} disabled={busy || loading || !status?.disponivel || !status.conectado || status.requerReconexao || status.falhas === 0} onClick={() => run(retryGoogleAgenda, 'Consultas com falha reenviadas para sincronização. Atualize o estado após alguns instantes.')}>{busy ? 'Enviando…' : 'Sincronizar Consultas'}</button>
      <button className="px-2 py-2 text-sm font-semibold text-pine underline disabled:opacity-40" disabled={busy || loading} onClick={reload}>Atualizar estado</button>
      {status?.conectado && <button className="px-2 py-2 text-sm font-semibold text-pine underline disabled:opacity-40" disabled={busy || loading} onClick={() => {
        if (window.confirm('Desconectar Google Agenda? Eventos já criados permanecem no calendário. Um próximo login Google pode pedir novo consentimento.')) run(disconnectGoogleAgenda, 'Google Agenda desconectado.')
      }}>Desconectar</button>}
    </div>
    <p className="mt-4 max-w-3xl text-xs leading-relaxed text-ink/65">Novas consultas sincronizam automaticamente após a conexão. Use Sincronizar Consultas para reenviar as que falharam. Consultas anteriores à conexão não são importadas.</p>
  </section>
}
