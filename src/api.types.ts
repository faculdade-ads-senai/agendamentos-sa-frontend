// Contratos 1.6.1 usados pelas novas operações. A interface existente permanece em JSX.
export type Perfil = 'ADMIN' | 'MEDICO' | 'PACIENTE'
export type StatusAgendamento = 'AGENDADA' | 'CANCELADA' | 'CONCLUIDA'
export interface HistoricoAcao {
  acao: 'AGENDAMENTO' | 'REAGENDAMENTO' | 'CANCELAMENTO' | 'CONCLUSAO' | 'CONVITE_EMITIDO' | 'CONVITE_UTILIZADO' | 'CONVITE_REVOGADO'
  responsavel: { id: number; nome: string } | null
  ocorridoEm: string | null
}
export interface Pagina<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}
export interface ConviteResponse {
  id: number
  usuarioId: number
  administradorId: number
  criadoEm: string
  expiraEm: string
  status: 'PENDENTE' | 'EXPIRADO' | 'UTILIZADO' | 'REVOGADO'
  link: string | null
  historico?: HistoricoAcao[]
}
export interface MedicoResponse {
  id: number
  usuarioId: number | null
  nome: string
  email: string | null
  crm: string
  ufCrm: string
  especialidade: string
  ativo: boolean
  criadoEm: string
  atualizadoEm: string
}
export interface AgendamentoResponse {
  id: number
  paciente: { id: number; nome: string }
  medico: { id: number; nome: string; especialidade: string }
  inicio: string
  fim: string
  status: StatusAgendamento
  motivoCancelamento?: string | null
  canceladoEm?: string | null
  criadoEm: string
  atualizadoEm: string
  historico?: HistoricoAcao[]
}
export interface GoogleAgendaStatus {
  disponivel: boolean
  conectado: boolean
  sincronizacaoAtiva: boolean
  requerReconexao: boolean
  falhas: number
}
export interface AppointmentView extends Omit<AgendamentoResponse, 'paciente' | 'medico'> {
  paciente: string
  medico: string
  pacienteId: number
  medicoId: number
  especialidade: string
  tipo: string
}
export interface DadosPessoaisRequest {
  cpf: string
  dataNascimento: string
  telefone?: string | null
  endereco?: string | null
}
type DadosProfissionais = { crm: string; ufCrm: string; especialidade: string }
export type MedicoRequest = DadosProfissionais & (
  | { usuarioId: number; nome?: never; email?: never; dadosPessoais?: never }
  | { usuarioId?: never; nome: string; email: string; dadosPessoais: DadosPessoaisRequest }
)
export interface FiltrosAgendamentos {
  status?: StatusAgendamento | ''
  inicio?: string
  fim?: string
  medicoId?: number | string
  pacienteId?: number | string
}
export interface FiltrosMedicos { ativo?: boolean | ''; especialidade?: string }
