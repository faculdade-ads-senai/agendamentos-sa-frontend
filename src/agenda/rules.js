// @ts-check
/**
 * Aplicar somente a uma consulta retornada pelo servidor para o usuário atual.
 * @param {Pick<import('../api.types').AgendamentoResponse, 'inicio' | 'fim' | 'status'>} appointment
 * @param {import('../api.types').Perfil} perfil
 * @param {number} now
 */
export function appointmentPermissions(appointment, perfil, now = Date.now()) {
  const remaining = new Date(appointment.inicio).getTime() - now
  const scheduled = appointment.status === 'AGENDADA'
  const canChange = scheduled && remaining > 0 && (perfil !== 'PACIENTE' || remaining >= 86400000)
  return {
    cancel: canChange,
    reschedule: canChange && perfil !== 'MEDICO',
    complete: scheduled && perfil !== 'PACIENTE' && new Date(appointment.fim).getTime() < now,
  }
}

/** @param {string} value */
export function clinicDateTime(value) {
  return new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
}
