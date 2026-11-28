import React, { useCallback, useEffect, useState } from 'react'
import { listNotifications, readNotification } from '../api.jsx'
import useResource from '../components/useResource.js'
import useClinicClock from '../components/useClinicClock.js'
import { Feedback, secondaryClass } from '../components/Form.jsx'
import useHomeAppointments from '../agenda/useHomeAppointments.js'
import AppointmentControls from '../agenda/AppointmentControls.jsx'
import AppointmentStatus from '../agenda/AppointmentStatus.jsx'
import { clinicTime, doctorOverview } from '../agenda/home.js'
import { clinicDateTime } from '../agenda/rules.js'

export default function DoctorHome({ user, onInbox }) {
  const now = useClinicClock()
  const appointments = useHomeAppointments()
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const loadAlerts = useCallback(() => listNotifications(true), [revision])
  const notifications = useResource(loadAlerts)
  useEffect(() => {
    const changed = () => setRevision(value => value + 1)
    window.addEventListener('notifications-updated', changed)
    return () => window.removeEventListener('notifications-updated', changed)
  }, [])
  const overview = doctorOverview(appointments.data || [], now)
  const alerts = (notifications.data || []).filter(item => ['CANCELAMENTO', 'ALTERACAO'].includes(item.tipo))
    .sort((left, right) => Date.parse(right.criadaEm) - Date.parse(left.criadaEm)).slice(0, 5)
  async function mark(id) {
    if (busy != null) return
    setBusy(id); setError('')
    try { await readNotification(id); window.dispatchEvent(new Event('notifications-updated')) }
    catch (problem) { setError(problem.message) }
    finally { setBusy(null) }
  }
  return <>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><p className="mb-2 text-sm text-pine">Olá, {user.nome}</p><h1 className="font-serif text-4xl md:text-5xl">Sua agenda de hoje</h1><p className="mt-3 text-sm text-ink/65 first-letter:uppercase">{new Date(now).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'full' })} · Horário de Brasília</p></div>
      <button disabled={appointments.loading || notifications.loading} className={secondaryClass} onClick={() => { appointments.reload(); notifications.reload() }}>Atualizar painel</button>
    </div>

    <Feedback error={appointments.error} />
    {appointments.loading ? <p role="status" className="mb-6 text-sm">Carregando sua agenda…</p> : appointments.data && <>
      <section aria-label="Resumo do dia"><dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[[overview.scheduled, 'Agendadas'], [overview.completed, 'Concluídas'], [overview.cancelled, 'Canceladas'], [overview.patients, 'Pacientes na agenda']].map(([value, label]) => <div key={label} className="rounded-2xl border border-ink/15 bg-white p-5"><dt className="text-sm text-ink/65">{label}</dt><dd className="mt-3 font-serif text-4xl text-pine">{value}</dd></div>)}
      </dl><p className="mt-3 text-xs text-ink/60">Pacientes distintos em consultas agendadas ou concluídas do dia.</p></section>

      <section aria-labelledby="doctor-next" className="mt-7 rounded-2xl border border-pine/20 bg-mint/50 p-6 md:p-8">
        <h2 id="doctor-next" className="font-serif text-3xl">Próximo paciente</h2>
        {overview.next ? <><div className="mt-4 flex flex-wrap items-center gap-3"><p className="text-2xl font-semibold text-pine">{clinicTime(overview.next.inicio)}</p><AppointmentStatus status={overview.next.status} /></div><h3 className="mt-3 text-xl font-semibold">{overview.next.paciente}</h3><p className="mt-1 text-sm text-ink/65">{overview.next.especialidade}</p><AppointmentControls appointment={overview.next} user={user} now={now} onChanged={appointments.reload} /></> : <p className="mt-4 text-sm text-ink/65">Nenhum próximo paciente agendado para hoje.</p>}
      </section>

      <section aria-labelledby="doctor-day" className="mt-9">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="doctor-day" className="font-serif text-3xl">Atendimentos do dia</h2><a href="#/agenda" className="text-sm font-semibold text-pine underline">Abrir agenda completa</a></div>
        <ul className="mt-5 grid gap-4">{overview.today.map(item => <li key={item.id}><article aria-label={`Consulta de ${item.paciente}`} className="rounded-2xl border border-ink/15 bg-white p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-start gap-5"><p className="font-serif text-3xl text-pine">{clinicTime(item.inicio)}</p><div><h3 className="font-semibold">{item.paciente}</h3><p className="mt-1 text-sm text-ink/65">{item.especialidade} · até {clinicTime(item.fim)}</p></div></div><AppointmentStatus status={item.status} /></div>
          {item.motivoCancelamento && <p className="mt-4 text-sm text-ink/65">Motivo do cancelamento: {item.motivoCancelamento}</p>}
          <AppointmentControls appointment={item} user={user} now={now} onChanged={appointments.reload} />
        </article></li>)}{!overview.today.length && <li className="rounded-2xl border border-ink/15 bg-white p-6 text-sm text-ink/65">Nenhuma consulta na sua agenda hoje.</li>}</ul>
      </section>
    </>}

    <section aria-labelledby="doctor-alerts" className="mt-9 rounded-2xl border border-ink/15 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="doctor-alerts" className="font-serif text-3xl">Avisos da agenda</h2><p className="mt-2 text-sm text-ink/65">Alterações e cancelamentos não lidos.</p></div><button className={secondaryClass} onClick={onInbox}>Ver caixa de entrada</button></div>
      <Feedback error={error || notifications.error} />
      {notifications.loading ? <p role="status" className="mt-5 text-sm">Carregando avisos…</p> : notifications.data && <ul className="mt-5 grid gap-4">{alerts.map(item => <li key={item.id} className="rounded-xl border border-ink/15 p-4">
        <p className="text-sm font-semibold">{item.tipo === 'CANCELAMENTO' ? 'Cancelamento' : 'Alteração de horário'}</p><p className="mt-2 text-sm">{item.mensagem}</p><p className="mt-2 text-xs text-ink/60">{clinicDateTime(item.criadaEm)}</p>
        <div className="mt-4 flex flex-wrap gap-4"><a className="text-sm font-semibold text-pine underline" href={`#/agendamentos/${item.agendamentoId}`}>Ver consulta</a><button disabled={busy != null} onClick={() => mark(item.id)} className="text-sm text-pine underline disabled:opacity-40">{busy === item.id ? 'Salvando…' : 'Marcar como lida'}</button></div>
      </li>)}{!alerts.length && <li className="text-sm text-ink/65">Nenhum aviso pendente de alteração ou cancelamento.</li>}</ul>}
      {notifications.error && <button className={`${secondaryClass} mt-4`} onClick={notifications.reload}>Recarregar avisos</button>}
    </section>
  </>
}
