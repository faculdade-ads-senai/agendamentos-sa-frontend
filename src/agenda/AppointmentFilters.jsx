import React, { useEffect, useState } from 'react'
import { listAll, listDoctors } from '../api.jsx'
import { Field, Feedback, buttonClass, fieldClass, secondaryClass } from '../components/Form.jsx'

const empty = { status: '', inicio: '', fim: '', medicoId: '', pacienteId: '' }
export default function AppointmentFilters({ admin, onApply }) {
  const [values, setValues] = useState(empty)
  const [options, setOptions] = useState({ doctors: [], patients: [] })
  const [loading, setLoading] = useState(admin)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!admin) return
    let active = true
    setLoading(true); setError('')
    Promise.all([listDoctors(), listAll('/api/v1/usuarios')]).then(([doctors, users]) => {
      if (active) setOptions({ doctors, patients: users.filter(item => item.perfil === 'PACIENTE') })
    }).catch(problem => { if (active) setError(problem.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [admin, revision])
  function change(key, value) { setValues(previous => ({ ...previous, [key]: value })) }
  return <form className="mt-6 rounded-2xl border border-ink/15 bg-white p-5" onSubmit={event => {
    event.preventDefault()
    if (admin && values.inicio && values.fim && values.inicio > values.fim) { setError('A data final deve ser igual ou posterior à inicial.'); return }
    setError(''); onApply(admin ? values : { status: values.status })
  }}>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid gap-2 text-sm font-semibold">Status<select className={fieldClass} value={values.status} onChange={event => change('status', event.target.value)}><option value="">Todos</option>{['AGENDADA', 'CANCELADA', 'CONCLUIDA'].map(status => <option key={status}>{status}</option>)}</select></label>
      {admin && <>
        <Field label="Data inicial" type="date" value={values.inicio} onChange={event => change('inicio', event.target.value)} />
        <Field label="Data final" type="date" min={values.inicio || undefined} value={values.fim} onChange={event => change('fim', event.target.value)} />
        <label className="grid gap-2 text-sm font-semibold">Médico<select className={fieldClass} disabled={loading} value={values.medicoId} onChange={event => change('medicoId', event.target.value)}><option value="">Todos</option>{options.doctors.map(item => <option key={item.id} value={item.id}>{item.nome}{!item.ativo ? ' · Inativo' : ''}</option>)}</select></label>
        <label className="grid gap-2 text-sm font-semibold">Paciente<select className={fieldClass} disabled={loading} value={values.pacienteId} onChange={event => change('pacienteId', event.target.value)}><option value="">Todos</option>{options.patients.map(item => <option key={item.id} value={item.id}>{item.nome}{!item.ativo ? ' · Inativo' : ''}</option>)}</select></label>
      </>}
    </div>
    {loading && <p role="status" className="mt-3 text-sm">Carregando filtros…</p>}
    <Feedback error={error} />
    <div className="mt-4 flex flex-wrap gap-3"><button className={buttonClass}>Aplicar filtros</button><button type="button" className={secondaryClass} onClick={() => { setValues(empty); onApply({}) }}>Limpar filtros</button>{error && admin && <button type="button" className={secondaryClass} onClick={() => setRevision(value => value + 1)}>Recarregar opções</button>}</div>
  </form>
}
