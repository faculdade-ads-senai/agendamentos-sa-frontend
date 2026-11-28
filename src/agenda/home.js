// @ts-check
/** @param {string | number | Date} value */
export function clinicDay(value = Date.now()) {
  return new Date(value).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
}

/** @param {string} value */
export function clinicTime(value) {
  return new Date(value).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
}

/** @param {string} value */
export function normalizeSearch(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim()
}

/** @param {import('../api.types').AppointmentView[]} items @param {number} now */
export function patientOverview(items, now = Date.now()) {
  const ordered = [...items].sort((left, right) => Date.parse(left.inicio) - Date.parse(right.inicio))
  const next = ordered.find(item => item.status === 'AGENDADA' && Date.parse(item.inicio) >= now) || null
  const history = ordered.filter(item => item.status !== 'AGENDADA' || Date.parse(item.fim) < now).reverse()
  return { next, history: history.slice(0, 3) }
}

/** @param {import('../api.types').AppointmentView[]} items @param {number} now */
export function doctorOverview(items, now = Date.now()) {
  const today = items.filter(item => clinicDay(item.inicio) === clinicDay(now))
    .sort((left, right) => Date.parse(left.inicio) - Date.parse(right.inicio))
  return {
    today,
    next: today.find(item => item.status === 'AGENDADA' && Date.parse(item.inicio) >= now) || null,
    scheduled: today.filter(item => item.status === 'AGENDADA').length,
    completed: today.filter(item => item.status === 'CONCLUIDA').length,
    cancelled: today.filter(item => item.status === 'CANCELADA').length,
    patients: new Set(today.filter(item => item.status !== 'CANCELADA').map(item => item.pacienteId)).size,
  }
}
