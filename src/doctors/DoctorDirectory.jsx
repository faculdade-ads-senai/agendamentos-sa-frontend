import React, { useCallback, useState } from 'react'
import { listDoctors } from '../api.jsx'
import { Field, Feedback, buttonClass, secondaryClass } from '../components/Form.jsx'
import useResource from '../components/useResource.js'

export default function DoctorDirectory() {
  const [specialty, setSpecialty] = useState('')
  const [filter, setFilter] = useState('')
  const load = useCallback(() => listDoctors({ ativo: true, especialidade: filter }), [filter])
  const { data, loading, error, reload } = useResource(load)
  return <section>
    <h1 className="font-serif text-4xl">Equipe médica</h1>
    <form className="my-6 flex max-w-xl flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); setFilter(specialty.trim()) }}>
      <Field label="Especialidade" maxLength={100} value={specialty} onChange={event => setSpecialty(event.target.value)} />
      <button className={buttonClass}>Filtrar equipe</button>
    </form>
    <Feedback error={error} />
    {loading ? <p role="status">Carregando equipe…</p> : data && <ul className="grid gap-4 md:grid-cols-2">{data.map(doctor => <li key={doctor.id} className="rounded-2xl border border-ink/15 bg-white p-6">
      <h2 className="text-lg font-semibold">{doctor.nome}</h2>
      <p className="my-3 text-sm">{doctor.especialidade} · CRM {doctor.crm}/{doctor.ufCrm}</p>
      <a className="text-sm text-pine underline" href={`#/medicos/${doctor.id}`}>Ver médico e horários</a>
    </li>)}{!data.length && <li className="text-sm">Nenhum médico encontrado.</li>}</ul>}
    {error && <button className={secondaryClass} onClick={reload}>Tentar novamente</button>}
  </section>
}
