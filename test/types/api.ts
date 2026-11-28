import { completeAppointment, getAppointment, getDoctor, getGoogleAgendaStatus, listInvites, revokeInvite, retryGoogleAgenda, disconnectGoogleAgenda, getSessionStatus, getUnreadNotificationCount } from '../../src/api.jsx'
import type { AgendamentoResponse, ConviteResponse, GoogleAgendaStatus, MedicoRequest, MedicoResponse } from '../../src/api.types'

// Check the actual service signatures without executing requests or changing the JSX stack.
const appointment: (id: number) => Promise<AgendamentoResponse> = getAppointment
const complete: typeof appointment = completeAppointment
const doctor: (id: number) => Promise<MedicoResponse> = getDoctor
const invites: (id: number) => Promise<ConviteResponse[]> = listInvites
const google: () => Promise<GoogleAgendaStatus> = getGoogleAgendaStatus
const revoke: (userId: number, inviteId: number) => Promise<null> = revokeInvite
const calendarRetry: () => Promise<null> = retryGoogleAgenda
const disconnect: typeof calendarRetry = disconnectGoogleAgenda
const session: () => Promise<{ autenticado: boolean }> = getSessionStatus
const unreadCount: () => Promise<number> = getUnreadNotificationCount
const linked: MedicoRequest = { usuarioId: 5, crm: '12345', ufCrm: 'SC', especialidade: 'Clínica geral' }
const full: MedicoRequest = { nome: 'Pessoa fictícia', email: 'pessoa@example.com', dadosPessoais: { cpf: '52998224725', dataNascimento: '1990-05-20' }, crm: '12345', ufCrm: 'SC', especialidade: 'Clínica geral' }
// @ts-expect-error Os dois modos de cadastro profissional são mutuamente exclusivos.
const invalid: MedicoRequest = { ...full, usuarioId: 5 }
void [appointment, complete, doctor, invites, google, revoke, calendarRetry, disconnect, session, unreadCount, linked, full, invalid]
