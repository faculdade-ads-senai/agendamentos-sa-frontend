import React, { useCallback, useState } from 'react'
import { createInvite, getUser, listInvites, revokeInvite } from '../api.jsx'
import { Feedback, buttonClass, fieldClass, secondaryClass } from '../components/Form.jsx'
import useResource from '../components/useResource.js'
import { clinicDateTime } from '../agenda/rules.js'
import ActionHistory from '../components/ActionHistory.jsx'
import InviteConfirmation from './InviteConfirmation.jsx'

export default function Invites({ userId }) {
  const load = useCallback(async () => {
    const [user, invites] = await Promise.all([getUser(userId), listInvites(userId)])
    return { user, invites }
  }, [userId])
  const { data, loading, error: loadError, reload } = useResource(load)
  const [invite, setInvite] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmInvite, setConfirmInvite] = useState(false)
  async function run(action, message) {
    if (busy) return
    setBusy(true); setError(''); setNotice(''); setInvite(null)
    try { await action(); setNotice(message) }
    catch (problem) { setError(problem.message) }
    finally { setBusy(false); reload() }
  }
  return <section>
    <a href="#/usuarios" className="text-sm text-pine underline">Voltar aos usuários</a>
    <h1 className="mt-4 font-serif text-4xl">Convites do usuário</h1>
    <Feedback error={error || loadError} notice={notice} />
    {confirmInvite && data && <InviteConfirmation user={data.user} onClose={() => setConfirmInvite(false)} onConfirm={() => {
      setConfirmInvite(false)
      run(async () => setInvite(await createInvite(userId)), 'Convite gerado.')
    }} />}
    {invite && <div role="region" aria-label="Convite gerado" className="my-5 rounded-2xl border border-pine/30 bg-white p-5">
      <p className="text-sm">Válido até {clinicDateTime(invite.expiraEm)}. Copie antes de sair desta tela.</p>
      <label className="my-4 grid gap-2 text-sm">Link do convite<input className={fieldClass} readOnly value={invite.link} onFocus={event => event.target.select()} /></label>
      <div className="flex gap-3"><button className={secondaryClass} onClick={async () => {
        try { await navigator.clipboard.writeText(invite.link); setNotice('Link copiado.') }
        catch { setNotice('Selecione o link e copie manualmente.') }
      }}>Copiar link</button><button className={secondaryClass} onClick={() => setInvite(null)}>Fechar convite</button></div>
    </div>}
    {loading ? <p role="status">Carregando convites…</p> : data && <>
      <p className="my-5">{data.user.nome} · {data.user.email}</p>
      <button className={buttonClass} disabled={busy || !data.user.ativo || data.user.master || Boolean(data.user.ativadoEm)} onClick={() => setConfirmInvite(true)}>Gerar convite</button>
      <ul className="mt-6 grid gap-4">{data.invites.map(item => <li key={item.id} className="rounded-2xl border border-ink/15 bg-white p-5">
        <p className="font-semibold">{item.status}</p>
        <p className="my-3 text-sm">Criado em {clinicDateTime(item.criadoEm)} · Validade: {clinicDateTime(item.expiraEm)}</p>
        <ActionHistory items={item.historico} />
        {item.status === 'PENDENTE' && new Date(item.expiraEm).getTime() > Date.now() && <button disabled={busy} className={secondaryClass} onClick={() => {
          if (window.confirm('Revogar este convite? O link deixará de permitir a ativação.')) run(() => revokeInvite(userId, item.id), 'Convite revogado.')
        }}>Revogar convite</button>}
      </li>)}{!data.invites.length && <li className="rounded-xl border border-ink/15 p-6 text-sm">Nenhum convite emitido.</li>}</ul>
    </>}
    <button disabled={busy || loading} className={`${secondaryClass} mt-5`} onClick={reload}>Atualizar convites</button>
  </section>
}
