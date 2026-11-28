import React, { useState } from 'react'
import { getClinic } from '../api.jsx'
import useResource from '../components/useResource.js'
import useClinicClock from '../components/useClinicClock.js'
import { Feedback, fieldClass, buttonClass, secondaryClass } from '../components/Form.jsx'
import useHomeAppointments from '../agenda/useHomeAppointments.js'
import AppointmentControls from '../agenda/AppointmentControls.jsx'
import AppointmentStatus from '../agenda/AppointmentStatus.jsx'
import { clinicDay, normalizeSearch, patientOverview } from '../agenda/home.js'
import { clinicDateTime } from '../agenda/rules.js'
import ActionHistory from '../components/ActionHistory.jsx'

export default function PatientHome({ user, onBook, refresh }) {
  const clinic = useResource(getClinic)
  const appointments = useHomeAppointments(refresh)
  const now = useClinicClock()
  const [search, setSearch] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [todayOnly, setTodayOnly] = useState(false)
  const doctors = clinic.data?.medicos?.filter(doctor => doctor.ativo) || []
  const specialties = [...new Set(doctors.map(doctor => doctor.especialidade))].sort((left, right) => left.localeCompare(right, 'pt-BR'))
  const found = doctors.filter(doctor => (!specialty || doctor.especialidade === specialty)
    && normalizeSearch(`${doctor.nome} ${doctor.especialidade}`).includes(normalizeSearch(search)))
  const overview = patientOverview(appointments.data || [], now)
  function book(doctorId) { onBook({ doctorId, ...(todayOnly ? { day: clinicDay(now) } : {}) }) }

  return <>
    <p className="mb-5 text-sm text-ink/65">Olá, {user.nome}</p>
    <section className="rounded-3xl bg-pine px-6 py-8 text-white md:px-10 md:py-9">
      <p className="mb-3 text-sm text-mint">{clinic.data?.nome || 'Agenda Médica'}</p>
      <h1 className="max-w-xl font-serif text-4xl md:text-5xl">Agendar e consultar</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/80">Escolha seu médico, encontre um horário e acompanhe suas próximas consultas.</p>
      {clinic.data?.descricao && <p className="mt-3 max-w-lg text-sm text-white/75">{clinic.data.descricao}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button onClick={() => onBook()} className="rounded-xl bg-mint px-5 py-3 text-sm font-semibold text-pine hover:bg-white">Agendar consulta</button>
        <a href="#/minhas-consultas" className="rounded-xl border border-white/35 px-5 py-3 text-sm font-semibold hover:bg-white/10">Minhas consultas</a>
      </div>
    </section>

    <section aria-labelledby="patient-next" className="mt-6 rounded-2xl border border-ink/15 bg-white p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="patient-next" className="font-serif text-3xl">Próxima consulta</h2><button className={secondaryClass} disabled={appointments.loading} onClick={appointments.reload}>Atualizar consultas</button></div>
      <Feedback error={appointments.error} />
      {appointments.loading ? <p role="status" className="mt-4 text-sm">Carregando suas consultas…</p> : appointments.data && (overview.next ? <>
        <div className="mt-5 flex flex-wrap items-center gap-3"><p className="text-lg font-semibold">{clinicDateTime(overview.next.inicio)}</p><AppointmentStatus status={overview.next.status} /></div>
        <p className="mt-2 text-sm">{overview.next.medico} · {overview.next.especialidade}</p>
        <p className="mt-2 text-xs text-ink/60">Horário de Brasília</p>
        <AppointmentControls appointment={overview.next} user={user} now={now} onChanged={appointments.reload} />
      </> : <div className="mt-5"><p className="text-sm text-ink/65">Você não tem consultas futuras agendadas.</p><button className={`${buttonClass} mt-4`} onClick={() => onBook()}>Escolher um médico</button></div>)}
    </section>

    <section className="mt-10" aria-labelledby="clinic-doctors">
      <h2 id="clinic-doctors" className="font-serif text-3xl">Encontre um médico</h2>
      <p className="mt-2 text-sm text-ink/65">Busque pelo nome ou escolha uma especialidade disponível.</p>
      <div className="mt-5 grid gap-4 rounded-2xl border border-ink/15 bg-white p-5 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <label className="grid gap-2 text-sm font-semibold">Médico ou especialidade<input type="search" className={fieldClass} value={search} onChange={event => setSearch(event.target.value)} placeholder="Digite um nome ou especialidade" /></label>
        <label className="grid gap-2 text-sm font-semibold">Especialidade<select className={fieldClass} value={specialty} onChange={event => setSpecialty(event.target.value)}><option value="">Todas</option>{specialties.map(item => <option key={item}>{item}</option>)}</select></label>
        <label className="flex items-center gap-2 py-3 text-sm"><input type="checkbox" className="size-4 accent-pine" checked={todayOnly} onChange={event => setTodayOnly(event.target.checked)} />Atendimento hoje</label>
      </div>
      {todayOnly && <p className="mt-3 text-sm text-ink/65">Selecione um médico para consultar os horários disponíveis de hoje.</p>}
      <Feedback error={clinic.error} />
      {clinic.loading ? <p role="status" className="mt-5 text-sm">Carregando equipe médica…</p> : clinic.data && <>
        {specialties.length > 0 && <div aria-label="Especialidades disponíveis" className="my-5 flex flex-wrap gap-2">
          {specialties.map(item => <button key={item} type="button" aria-pressed={specialty === item} onClick={() => { setSpecialty(specialty === item ? '' : item); setSearch('') }} className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm ${specialty === item ? 'border-pine bg-pine text-white' : 'border-ink/15 bg-white text-pine hover:bg-mint'}`}><span aria-hidden="true" className="text-lg">+</span>{item}</button>)}
        </div>}
        <p aria-live="polite" className="mb-4 mt-5 text-sm text-ink/60">{found.length} médico(s) encontrado(s)</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {found.map(doctor => <article key={doctor.id} aria-label={`Médico ${doctor.nome}`} className="rounded-2xl border border-ink/15 bg-white p-6">
          <div aria-hidden="true" className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-mint text-lg font-semibold text-pine">{doctor.nome.split(' ').map(part => part[0]).slice(0, 2).join('')}</div>
          <h3 className="font-semibold">{doctor.nome}</h3>
          <p className="mt-1 text-sm text-ink/65">{doctor.especialidade}</p>
          <p className="mt-2 text-xs text-ink/60">CRM {doctor.crm}/{doctor.ufCrm}</p>
          <div className="mt-5 flex flex-wrap items-center gap-4"><button onClick={() => book(doctor.id)} className="text-sm font-semibold text-pine underline underline-offset-4">{todayOnly ? 'Ver horários de hoje' : 'Agendar consulta'}</button><a className="text-sm text-ink/65 underline" href={`#/medicos/${doctor.id}`}>Ver médico</a></div>
        </article>)}
        </div>
        {!found.length && <p className="rounded-xl border border-ink/15 bg-white p-5 text-sm text-ink/65">{doctors.length ? 'Nenhum médico corresponde à busca. Tente outro nome ou especialidade.' : 'Nenhum médico disponível para agendamento.'}</p>}
      </>}
      {clinic.error && <button className={secondaryClass} onClick={clinic.reload}>Recarregar equipe</button>}
    </section>

    <section aria-labelledby="patient-history" className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="patient-history" className="font-serif text-3xl">Histórico recente</h2><a href="#/minhas-consultas" className="text-sm font-semibold text-pine underline">Ver histórico completo</a></div>
      {appointments.loading ? <p role="status" className="mt-4 text-sm">Carregando histórico…</p> : appointments.error ? <p className="mt-4 text-sm text-ink/65">Atualize suas consultas para consultar o histórico.</p> : <ul className="mt-5 grid gap-4 md:grid-cols-3">
        {overview.history.map(item => <li key={item.id} className="rounded-2xl border border-ink/15 bg-white p-5">
          <AppointmentStatus status={item.status} /><h3 className="mt-3 font-semibold">{item.especialidade}</h3><p className="mt-1 text-sm">{item.medico}</p><p className="mt-2 text-sm text-ink/60">{clinicDateTime(item.inicio)}</p>
          <ActionHistory items={item.historico} compact />
          <a href={`#/agendamentos/${item.id}`} className="mt-4 inline-block text-sm text-pine underline">Ver detalhes</a>
          <div className="mt-4"><button className={secondaryClass} disabled={!doctors.some(doctor => doctor.id === item.medicoId)} onClick={() => onBook({ doctorId: item.medicoId })}>Agendar novamente</button></div>
        </li>)}
        {!overview.history.length && <li className="text-sm text-ink/65">Seu histórico de consultas está vazio.</li>}
      </ul>}
    </section>
    {clinic.data?.orientacoes && <aside className="mt-8 rounded-2xl border border-ink/15 p-6">
      <h2 className="mb-2 font-semibold">Antes da consulta</h2>
      <p className="max-w-3xl text-sm leading-relaxed text-ink/70">{clinic.data.orientacoes}</p>
    </aside>}
  </>
}
