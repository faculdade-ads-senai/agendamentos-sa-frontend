import React, { useCallback, useState } from 'react'
import { getDoctor, listAll, listDoctors, saveDoctor } from '../api.jsx'
import { Field, Feedback, buttonClass, fieldClass, secondaryClass } from '../components/Form.jsx'
import useResource from '../components/useResource.js'
import PersonalFields from '../users/PersonalFields.jsx'
import { emptyPersonal, oldBirth, personalPayload, validatePersonal } from '../users/personal.js'

export default function DoctorRegistration({ id }) {
  const linking = id != null
  const [mode, setMode] = useState(linking ? 'existing' : 'new')
  const [values, setValues] = useState({ nome: '', email: '', crm: '', ufCrm: '', especialidade: '', usuarioId: '', ...emptyPersonal })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)
  const load = useCallback(async () => {
    const [users, doctors, doctor] = await Promise.all([listAll('/api/v1/usuarios'), listDoctors(), linking ? getDoctor(id) : Promise.resolve(null)])
    const linked = new Set(doctors.filter(item => item.usuarioId != null).map(item => item.usuarioId))
    return { users: users.filter(item => item.perfil === 'MEDICO' && item.ativo && !linked.has(item.id)), doctor }
  }, [id, linking])
  const { data, loading, error: loadError, reload } = useResource(load)
  function change(name, value) { setValues(previous => ({ ...previous, [name]: value })); setError('') }
  async function submit(event) {
    event.preventDefault()
    if (busy || !data || (linking && data.doctor?.usuarioId)) return
    if (mode === 'new') {
      const validation = validatePersonal(values)
      if (validation) { setError(validation); return }
      if (oldBirth(values.dataNascimento) && !window.confirm('Nascimento anterior a 120 anos. Confirma a data informada?')) return
    } else if (!data.users.some(item => item.id === Number(values.usuarioId))) { setError('Selecione um usuário médico ativo sem ficha.'); return }
    setBusy(true); setError('')
    try {
      const identity = mode === 'new' ? { nome: values.nome.trim(), email: values.email.trim(), dadosPessoais: personalPayload(values) } : { usuarioId: Number(values.usuarioId) }
      const body = linking ? identity : { ...identity, crm: values.crm.trim(), ufCrm: values.ufCrm, especialidade: values.especialidade.trim() }
      setCreated(await saveDoctor(body, id))
    } catch (problem) { setError(problem.message) }
    finally { setBusy(false) }
  }
  return <section>
    <a href="#/medicos" className="text-sm text-pine underline">Voltar aos médicos</a>
    <h1 className="mt-4 font-serif text-4xl">{linking ? 'Vincular usuário ao médico' : 'Cadastrar médico'}</h1>
    <Feedback error={error || loadError} />
    {created ? <div className="mt-6 rounded-2xl border border-pine/30 bg-white p-6">
      <p role="status">{linking ? 'Usuário vinculado.' : 'Médico cadastrado.'} O convite é emitido separadamente.</p>
      <div className="mt-5 flex flex-wrap gap-3"><a className={buttonClass} href={`#/usuarios/${created.usuarioId}/convites`}>Gerenciar convite</a><a className={secondaryClass} href={`#/medicos/${created.id}`}>Ver médico</a></div>
    </div> : loading ? <p role="status" className="mt-5">Carregando cadastros…</p> : data && (linking && data.doctor?.usuarioId ? <p className="mt-5">Este médico já possui usuário vinculado.</p> : <form onSubmit={submit} className="mt-6 max-w-2xl rounded-2xl border border-ink/15 bg-white p-6">
      <fieldset disabled={busy} className="grid gap-5">
        {!linking && <label className="grid gap-2 text-sm font-semibold">Cadastro<select className={fieldClass} value={mode} onChange={event => { setMode(event.target.value); setError('') }}><option value="new">Criar usuário e ficha médica</option><option value="existing">Vincular usuário médico existente</option></select></label>}
        {linking && <p className="text-sm">{data.doctor?.nome} · CRM {data.doctor?.crm}/{data.doctor?.ufCrm}</p>}
        {mode === 'existing' ? <>
          <label className="grid gap-2 text-sm font-semibold">Usuário médico<select className={fieldClass} required value={values.usuarioId} onChange={event => change('usuarioId', event.target.value)}><option value="">Selecione</option>{data.users.map(item => <option value={item.id} key={item.id}>{item.nome} · {item.email}{!item.cadastroCompleto ? ' · Cadastro incompleto' : ''}</option>)}</select></label>
          {!data.users.length && <p className="text-sm">Nenhum usuário médico ativo sem ficha. <a className="text-pine underline" href="#/usuarios/novo">Cadastrar usuário</a></p>}
        </> : <>
          <Field label="Nome completo" required maxLength={120} value={values.nome} onChange={event => change('nome', event.target.value)} />
          <Field label="E-mail Google" required type="email" maxLength={254} value={values.email} onChange={event => change('email', event.target.value)} />
          <PersonalFields required values={values} onChange={change} />
        </>}
        {!linking && <>
          <Field label="CRM" required maxLength={20} value={values.crm} onChange={event => change('crm', event.target.value)} />
          <Field label="UF do CRM" required maxLength={2} pattern="[A-Z]{2}" value={values.ufCrm} onChange={event => change('ufCrm', event.target.value.toUpperCase())} />
          <Field label="Especialidade" required maxLength={100} value={values.especialidade} onChange={event => change('especialidade', event.target.value)} />
        </>}
        <button className={buttonClass} disabled={mode === 'existing' && !data.users.length}>{busy ? 'Salvando…' : linking ? 'Vincular usuário' : 'Salvar médico'}</button>
      </fieldset>
    </form>)}
    {loadError && <button className={secondaryClass} onClick={reload}>Tentar novamente</button>}
  </section>
}
