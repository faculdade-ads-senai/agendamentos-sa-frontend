import React, { useCallback, useState } from 'react'
import { getAvailableTimes, getDoctor, getDoctorSchedule } from '../api.jsx'
import { Field, Feedback, secondaryClass } from '../components/Form.jsx'
import useResource from '../components/useResource.js'
import { today } from '../users/personal.js'
import { clinicDateTime } from '../agenda/rules.js'

const days = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
export default function DoctorDetails({ id, user, onBook }) {
  const [day, setDay] = useState(today)
  const load = useCallback(async () => {
    const [doctor, schedule] = await Promise.all([getDoctor(id), getDoctorSchedule(id)])
    return { doctor, schedule }
  }, [id])
  const { data, loading, error, reload } = useResource(load)
  const loadTimes = useCallback(() => day ? getAvailableTimes(id, day) : Promise.resolve([]), [id, day])
  const slots = useResource(loadTimes)
  return <section>
    <a href={user.perfil === 'ADMIN' ? '#/medicos' : '#/equipe'} className="text-sm text-pine underline">Voltar aos médicos</a>
    <h1 className="mt-4 font-serif text-4xl">Detalhes do médico</h1>
    <Feedback error={error} />
    {loading ? <p role="status" className="mt-5">Carregando médico…</p> : data && <>
      <article className="mt-6 rounded-2xl border border-ink/15 bg-white p-6">
        <h2 className="text-xl font-semibold">{data.doctor.nome}</h2>
        <p className="my-3 text-sm">{data.doctor.especialidade} · CRM {data.doctor.crm}/{data.doctor.ufCrm} · {data.doctor.ativo ? 'Ativo' : 'Inativo'}</p>
        {user.perfil === 'ADMIN' && <div className="flex flex-wrap gap-4 text-sm text-pine underline">
          <a href="#/medicos">Editar disponibilidade e cadastro profissional</a>
          {data.doctor.usuarioId ? <><a href={`#/usuarios/${data.doctor.usuarioId}/editar`}>Cadastro completo</a><a href={`#/usuarios/${data.doctor.usuarioId}/convites`}>Gerenciar convites</a></> : <a href={`#/medicos/${id}/vincular`}>Vincular usuário ao médico legado</a>}
        </div>}
        <h3 className="mb-3 mt-6 font-semibold">Agenda semanal</h3>
        <ul className="grid gap-2 text-sm">{data.schedule.janelas.map((window, index) => <li key={index}>{days[window.diaSemana - 1]} · {window.horaInicio.slice(0, 5)} às {window.horaFim.slice(0, 5)} · {window.duracaoMinutos} minutos</li>)}</ul>
        {!data.schedule.janelas.length && <p className="text-sm text-ink/65">Sem janelas de atendimento.</p>}
      </article>
      <section className="mt-6 rounded-2xl border border-ink/15 bg-white p-6">
        <h2 className="mb-4 text-xl font-semibold">Horários disponíveis</h2>
        <div className="max-w-xs"><Field label="Dia da consulta" type="date" min={today()} required value={day} onChange={event => setDay(event.target.value)} /></div>
        <Feedback error={slots.error} />
        {slots.loading ? <p role="status" className="mt-4">Carregando horários…</p> : slots.data && <ul className="my-4 grid gap-2 text-sm">{slots.data.map(item => <li key={item.inicio}>{clinicDateTime(item.inicio)} até {clinicDateTime(item.fim)}</li>)}{!slots.data.length && <li>Nenhum horário disponível neste dia.</li>}</ul>}
        <div className="mt-5 flex flex-wrap gap-3">
          <button disabled={slots.loading || !day} className={secondaryClass} onClick={slots.reload}>Atualizar horários</button>
          {user.perfil !== 'MEDICO' && data.doctor.ativo && <button className={secondaryClass} onClick={onBook}>Agendar consulta</button>}
        </div>
      </section>
    </>}
    {error && <button className={secondaryClass} onClick={reload}>Tentar novamente</button>}
  </section>
}
