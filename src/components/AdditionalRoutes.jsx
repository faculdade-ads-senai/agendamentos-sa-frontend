import React from 'react'
import AppointmentDetails from '../agenda/AppointmentDetails.jsx'
import DoctorDetails from '../doctors/DoctorDetails.jsx'
import DoctorDirectory from '../doctors/DoctorDirectory.jsx'
import DoctorRegistration from '../doctors/DoctorRegistration.jsx'
import Invites from '../users/Invites.jsx'

// Rotas adicionais: o roteamento e os componentes já integrados continuam no App.
export function additionalRoute(hash, user, onBook) {
  const admin = user.perfil === 'ADMIN'
  const patient = user.perfil === 'PACIENTE'
  const denied = <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">Seu perfil não tem acesso a esta página.</p>
  if (hash === '#/integracoes/google-agenda' && !patient) return denied
  if (hash === '#/equipe') return <DoctorDirectory />
  if (hash === '#/medicos/novo') return admin ? <DoctorRegistration /> : denied
  const linking = /^#\/medicos\/([1-9]\d*)\/vincular$/.exec(hash)
  if (linking) return admin ? <DoctorRegistration key={hash} id={Number(linking[1])} /> : denied
  const doctor = /^#\/medicos\/([1-9]\d*)$/.exec(hash)
  if (doctor) return <DoctorDetails key={hash} id={Number(doctor[1])} user={user} onBook={onBook} />
  const appointment = /^#\/agendamentos\/([1-9]\d*)$/.exec(hash)
  if (appointment) return <AppointmentDetails key={hash} id={Number(appointment[1])} user={user} />
  const invites = /^#\/usuarios\/([1-9]\d*)\/convites$/.exec(hash)
  if (invites) return admin ? <Invites key={hash} userId={Number(invites[1])} /> : denied
  return null
}
