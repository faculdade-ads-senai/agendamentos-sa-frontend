import React from 'react'
import { clinicDateTime } from '../agenda/rules.js'

const labels = {
  AGENDAMENTO: 'Agendado', REAGENDAMENTO: 'Reagendado', CANCELAMENTO: 'Cancelado', CONCLUSAO: 'Concluído',
  CONVITE_EMITIDO: 'Convite emitido', CONVITE_UTILIZADO: 'Convite utilizado', CONVITE_REVOGADO: 'Convite revogado',
}

export default function ActionHistory({ items = [], compact = false }) {
  if (!items.length) return <p className="mt-4 text-xs text-ink/60">Autoria das ações não registrada neste histórico.</p>
  function entry(item) {
    return <>
      <p className="text-sm"><span className="font-semibold">{labels[item.acao] || 'Ação registrada'}</span>{item.responsavel?.nome ? ` por ${item.responsavel.nome}` : ' · Responsável não registrado'}</p>
      <p className="mt-1 text-xs text-ink/60">{item.ocorridoEm ? <time dateTime={item.ocorridoEm}>{clinicDateTime(item.ocorridoEm)}</time> : 'Data não registrada'}</p>
    </>
  }
  const list = <ol className="mt-3 grid gap-3 border-l border-ink/15 pl-4">{items.map((item, index) => <li key={`${item.acao}-${item.ocorridoEm}-${index}`}>{entry(item)}</li>)}</ol>
  return <section aria-label="Histórico de ações" className="mt-5 border-t border-ink/10 pt-4">
    {compact ? <>{entry(items.at(-1))}<details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-pine">Ver histórico de ações</summary>{list}</details></>
      : <><h3 className="text-sm font-semibold">Histórico de ações</h3>{list}</>}
  </section>
}
