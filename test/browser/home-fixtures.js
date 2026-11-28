import { expect } from '@playwright/test'

export const homeNow = '2026-11-28T12:00:00-03:00'
export const homeDoctors = [
  { id: 1, usuarioId: 8, nome: 'Ana Fictícia', especialidade: 'Cardiologia', crm: '100', ufCrm: 'SC', ativo: true },
  { id: 2, usuarioId: 9, nome: 'Bruno de Exemplo', especialidade: 'Neurologia', crm: '200', ufCrm: 'SC', ativo: true },
  { id: 3, usuarioId: 10, nome: 'Profissional Inativo', especialidade: 'Geral', crm: '300', ufCrm: 'SC', ativo: false },
]
export const homeAppointment = (id, inicio, status = 'AGENDADA', medicoId = 1, pacienteId = 3) => ({
  id, inicio, fim: new Date(Date.parse(inicio) + 1800000).toISOString(), status,
  medico: { id: medicoId, nome: homeDoctors.find(item => item.id === medicoId).nome, especialidade: homeDoctors.find(item => item.id === medicoId).especialidade },
  paciente: { id: pacienteId, nome: `Paciente fictício ${pacienteId}` },
})

export async function homeApi(page, { perfil = 'PACIENTE', appointments = [homeAppointment(1, '2026-11-29T13:00:00-03:00'), homeAppointment(2, '2026-11-27T09:00:00-03:00', 'CONCLUIDA', 2)], notifications = [], failAppointments = false } = {}) {
  await page.clock.install({ time: new Date(homeNow) })
  const items = structuredClone(appointments), notices = structuredClone(notifications), requests = []
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method(), pathname = url.pathname
    const body = request.postData() ? request.postDataJSON() : null
    requests.push({ pathname, method, body, params: Object.fromEntries(url.searchParams) })
    const send = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const pageOf = data => {
      const size = Number(url.searchParams.get('size') || 20), page = Number(url.searchParams.get('page') || 0)
      return send({ content: data.slice(page * size, (page + 1) * size), page, size, totalElements: data.length, totalPages: Math.ceil(data.length / size) })
    }
    if (pathname === '/api/v1/auth/me') return send({ id: 3, nome: 'Pessoa de teste', perfil, ativo: true, cadastroCompleto: true })
    if (pathname === '/api/v1/auth/csrf') return send({ headerName: 'X-CSRF-TOKEN', token: 'home-csrf' })
    if (method !== 'GET') {
      expect(request.headers()['x-csrf-token']).toBe('home-csrf')
      expect(request.headers()['authorization']).toBeUndefined()
    }
    if (pathname === '/api/v1/medicos') return pageOf(homeDoctors)
    if (pathname === '/api/v1/agendamentos/me') return failAppointments ? send({}, 503) : pageOf(items)
    if (/\/medicos\/\d+\/horarios-disponiveis$/.test(pathname)) return send([{ inicio: `${url.searchParams.get('data')}T14:00:00-03:00`, fim: `${url.searchParams.get('data')}T14:30:00-03:00` }])
    if (pathname === '/api/v1/agendamentos' && method === 'POST') {
      const created = homeAppointment(50, body.inicio, 'AGENDADA', body.medicoId)
      items.push(created)
      return send(created, 201)
    }
    const action = /^\/api\/v1\/agendamentos\/(\d+)\/(cancelamento|reagendamento|conclusao)$/.exec(pathname)
    if (action) {
      const item = items.find(item => item.id === Number(action[1]))
      if (!item) return send({ detail: 'Consulta indisponível.' }, 404)
      if (action[2] === 'cancelamento') { item.status = 'CANCELADA'; item.motivoCancelamento = body.motivo }
      if (action[2] === 'conclusao') item.status = 'CONCLUIDA'
      if (action[2] === 'reagendamento') { item.inicio = body.inicio; item.fim = new Date(Date.parse(body.inicio) + 1800000).toISOString() }
      return send(item)
    }
    if (pathname === '/api/v1/notificacoes/me') return pageOf(notices.filter(item => url.searchParams.get('somenteNaoLidas') !== 'true' || !item.lidaEm))
    const reading = /^\/api\/v1\/notificacoes\/(\d+)\/leitura$/.exec(pathname)
    if (reading) {
      const notice = notices.find(item => item.id === Number(reading[1]))
      if (!notice) return send({}, 404)
      notice.lidaEm = homeNow
      return route.fulfill({ status: 204 })
    }
    return send({ detail: 'Recurso não disponível no teste.' }, 404)
  })
  return { requests, recover: () => { failAppointments = false } }
}
