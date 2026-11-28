import React, { useState } from 'react'
import { completeAppointment } from '../api.jsx'
import { Feedback, buttonClass, secondaryClass } from '../components/Form.jsx'
import AppointmentAction from './AppointmentAction.jsx'
import { appointmentPermissions } from './rules.js'

export default function AppointmentControls({ appointment, user, now, onChanged }) {
  const [action, setAction] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const permissions = appointmentPermissions(appointment, user.perfil, now)
  function change(next) {
    const allowed = appointmentPermissions(appointment, user.perfil)[next === 'cancel' ? 'cancel' : 'reschedule']
    if (!allowed) { setError('O prazo desta ação terminou. Atualize a consulta ou fale com a clínica.'); return }
    setError(''); setAction(next)
  }
  async function complete() {
    if (busy || !appointmentPermissions(appointment, user.perfil).complete) return
    if (!window.confirm('Confirmar que esta consulta foi concluída?')) return
    setBusy(true); setError('')
    try { await completeAppointment(appointment.id); onChanged() }
    catch (problem) { setError(problem.message) }
    finally { setBusy(false) }
  }
  const deadline = user.perfil === 'PACIENTE' && appointment.status === 'AGENDADA'
    && Date.parse(appointment.inicio) > now && Date.parse(appointment.inicio) - now < 86400000
  return <>
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <a className={secondaryClass} href={`#/agendamentos/${appointment.id}`}>Detalhes da consulta</a>
      {permissions.reschedule && <button className={secondaryClass} disabled={busy} onClick={() => change('reschedule')}>Reagendar</button>}
      {permissions.cancel && <button className="rounded-xl border border-red-800/25 px-4 py-2 text-sm text-red-800 hover:bg-red-50 disabled:opacity-40" disabled={busy} onClick={() => change('cancel')}>Cancelar consulta</button>}
      {permissions.complete && <button className={buttonClass} disabled={busy} onClick={complete}>{busy ? 'Concluindo…' : 'Concluir consulta'}</button>}
    </div>
    {deadline && <p className="mt-3 text-xs text-ink/65">Para alterações com menos de 24 horas, fale com a clínica.</p>}
    <Feedback error={error} />
    {action && <AppointmentAction appointment={appointment} action={action} onClose={() => setAction(null)} onSaved={() => { setAction(null); onChanged() }} />}
  </>
}
