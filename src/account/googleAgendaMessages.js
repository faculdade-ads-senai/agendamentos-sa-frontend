// @ts-check
/** @param {string | null} code */
export function googleAgendaMessage(code) {
  if (!code) return ''
  const messages = {
    conectado: 'Google Agenda conectado. O estado da sincronização aparece abaixo.',
    consentimento_cancelado: 'Você cancelou o consentimento. Suas consultas continuam disponíveis.',
    consentimento_invalido: 'O consentimento expirou ou é inválido. Inicie uma nova conexão.',
    identidade_invalida: 'Não foi possível confirmar a identidade Google. Tente conectar novamente.',
    conta_google_diferente: 'Use a mesma conta Google utilizada para entrar na Agenda SA.',
    escopo_nao_autorizado: 'Autorize o acesso ao calendário para ativar a sincronização.',
    reconexao_necessaria: 'Conecte novamente para renovar a autorização do Google Agenda.',
    google_conexao: 'Google Agenda temporariamente indisponível. Tente novamente mais tarde.',
  }
  return messages[/** @type {keyof typeof messages} */ (code)] || 'Não foi possível conectar ao Google Agenda. Tente novamente mais tarde.'
}
