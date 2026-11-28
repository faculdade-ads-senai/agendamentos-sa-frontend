import React, { useCallback, useEffect, useState } from 'react'
import { completeAppointment, getAppointment } from '../api.jsx'
import { Feedback, buttonClass, secondaryClass } from '../components/Form.jsx'
import useResource from '../components/useResource.js'
import AppointmentAction from './AppointmentAction.jsx'
import { appointmentPermissions, clinicDateTime } from './rules.js'
import ActionHistory from '../components/ActionHistory.jsx'

export default function AppointmentDetails({ id, user }) {
  const load = useCallback(() => getAppointment(id), [id])
  const { data: appointment, loading, error: loadError, reload } = useResource(load)
  const [action, setAction] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const permissions = appointment ? appointmentPermissions(appointment, user.perfil, now) : {}
  async function complete() {
    if (busy || !permissions.complete || !window.confirm('Confirmar que esta consulta foi concluída?')) return
    setBusy(true); setError(''); setNotice('')
    try { await completeAppointment(id); setNotice('Consulta concluída.') }
    catch (problem) { setError(problem.message) }
    finally { setBusy(false); reload() }
  }
  return <section>
    <a className="text-sm text-pine underline" href={user.perfil === 'ADMIN' ? '#/agendamentos' : '#/minhas-consultas'}>Voltar às consultas</a>
    <h1 className="mt-4 font-serif text-4xl">Detalhes da consulta</h1>
    <Feedback error={error || loadError} notice={notice} />
    {loading ? <p role="status" className="mt-5">Carregando consulta…</p> : appointment && <div className="mt-6 max-w-2xl rounded-2xl border border-ink/15 bg-white p-6">
      <dl className="grid grid-cols-[auto_1fr] gap-4 text-sm">
        <dt>Status</dt><dd>{appointment.status}</dd>
        <dt>Paciente</dt><dd>{appointment.paciente.nome}</dd>
        <dt>Médico</dt><dd><a className="text-pine underline" href={`#/medicos/${appointment.medico.id}`}>{appointment.medico.nome}</a></dd>
        <dt>Especialidade</dt><dd>{appointment.medico.especialidade}</dd>
        <dt>Início</dt><dd>{clinicDateTime(appointment.inicio)}</dd>
        <dt>Fim</dt><dd>{clinicDateTime(appointment.fim)}</dd>
        {appointment.motivoCancelamento && <><dt>Cancelamento</dt><dd>{appointment.motivoCancelamento}</dd></>}
      </dl>
      <ActionHistory items={appointment.historico} />
      <div className="mt-6 flex flex-wrap gap-3">
        {permissions.reschedule && <button disabled={busy} className={secondaryClass} onClick={() => setAction('reschedule')}>Reagendar</button>}
        {permissions.cancel && <button disabled={busy} className={secondaryClass} onClick={() => setAction('cancel')}>Cancelar consulta</button>}
        {permissions.complete && <button disabled={busy} className={buttonClass} onClick={complete}>{busy ? 'Enviando…' : 'Concluir consulta'}</button>}
      </div>
      {appointment.status === 'AGENDADA' && user.perfil === 'PACIENTE' && !permissions.cancel && <p className="mt-4 text-sm text-ink/65">Para alterações fora do prazo de 24 horas, fale com a clínica.</p>}
    </div>}
    <button disabled={busy || loading} className={`${secondaryClass} mt-5`} onClick={reload}>Atualizar consulta</button>
    {action && appointment && <AppointmentAction action={action} appointment={{ ...appointment, paciente: appointment.paciente.nome, medico: appointment.medico.nome, medicoId: appointment.medico.id, especialidade: appointment.medico.especialidade }} onClose={() => setAction(null)} onSaved={() => { setAction(null); reload() }} />}
  </section>
}
