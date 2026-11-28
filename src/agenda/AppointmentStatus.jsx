import React from 'react'

const styles = {
  AGENDADA: 'bg-mint text-pine',
  CONCLUIDA: 'bg-pine text-white',
  CANCELADA: 'bg-red-50 text-red-800',
}
const labels = { AGENDADA: 'Agendada', CONCLUIDA: 'Concluída', CANCELADA: 'Cancelada' }
export default function AppointmentStatus({ status }) {
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[status] || 'bg-ink/10 text-ink'}`}>{labels[status] || status}</span>
}
