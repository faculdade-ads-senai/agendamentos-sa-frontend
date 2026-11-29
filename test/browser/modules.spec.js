import { test, expect } from '@playwright/test'

const user = (perfil = 'ADMIN') => ({ id: 1, nome: 'Pessoa fictícia', email: 'pessoa@example.com', perfil, ativo: true, master: false, ativadoEm: '2026-01-01T12:00:00Z', cadastroCompleto: true })
const doctor = { id: 4, usuarioId: 8, nome: 'Médica fictícia', email: 'medica@example.com', crm: '12345', ufCrm: 'SC', especialidade: 'Clínica geral', ativo: true }
const appointment = { id: 6, paciente: { id: 1, nome: 'Paciente fictício' }, medico: { id: 4, nome: doctor.nome, especialidade: doctor.especialidade }, inicio: '2020-01-01T10:00:00-03:00', fim: '2020-01-01T10:30:00-03:00', status: 'AGENDADA' }
const invite = { id: 7, usuarioId: 8, administradorId: 1, criadoEm: '2026-11-01T12:00:00Z', expiraEm: '2099-12-01T12:00:00Z', status: 'PENDENTE', link: null }
const connected = { disponivel: true, conectado: true, sincronizacaoAtiva: true, requerReconexao: false, falhas: 2 }

async function api(page, { perfil = 'ADMIN', overrides = {} } = {}) {
  const writes = [], reads = []
  let currentAppointment = structuredClone(appointment), google = { ...connected }, invites = [{ ...invite }]
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname, method = req.method()
    const send = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const empty = () => route.fulfill({ status: 204 })
    const paged = content => send({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 })
    if (path === '/api/v1/auth/me') return send(user(perfil))
    if (path.endsWith('/csrf')) return send({ headerName: 'X-CSRF-TOKEN', token: 'test-csrf' })
    if (method !== 'GET') {
      expect(req.headers()['x-csrf-token']).toBe('test-csrf')
      expect(req.headers()['authorization']).toBeUndefined()
      writes.push({ path, method, body: req.postData() ? req.postDataJSON() : null })
    } else reads.push(url)
    if (overrides[path]) return overrides[path]({ route, req, url, send, empty, paged })
    if (path === '/api/v1/medicos' && method === 'GET') return paged([doctor])
    if (path === '/api/v1/medicos' && method === 'POST') return send({ ...doctor, usuarioId: req.postDataJSON().usuarioId || 8 }, 201)
    if (path === '/api/v1/medicos/4' && method === 'PATCH') return send({ ...doctor, ...req.postDataJSON() })
    if (path === '/api/v1/medicos/4') return send(doctor)
    if (path.endsWith('/agenda')) return send({ medicoId: 4, janelas: [{ diaSemana: 1, horaInicio: '08:00:00', horaFim: '12:00:00', duracaoMinutos: 30 }] })
    if (path.endsWith('/horarios-disponiveis')) return send([])
    if (path === '/api/v1/usuarios') return paged([{ ...user('MEDICO'), id: 9, nome: 'Médico sem ficha' }, { ...user('PACIENTE'), id: 10, nome: 'Paciente fictício' }])
    if (path === '/api/v1/usuarios/8') return send({ ...user('MEDICO'), id: 8, nome: doctor.nome, ativadoEm: null })
    if (path === '/api/v1/usuarios/8/convites' && method === 'GET') return send(invites)
    if (path === '/api/v1/usuarios/8/convites' && method === 'POST') return send({ ...invite, link: 'http://localhost:8080/convite/ficticio' }, 201)
    if (path === '/api/v1/usuarios/8/convites/7') { invites = [{ ...invite, status: 'REVOGADO' }]; return empty() }
    if (path === '/api/v1/agendamentos/6/conclusao') { currentAppointment.status = 'CONCLUIDA'; return send(currentAppointment) }
    if (path === '/api/v1/agendamentos/6') return send(currentAppointment)
    if (path === '/api/v1/agendamentos' || path === '/api/v1/agendamentos/me') return paged([currentAppointment])
    if (path === '/api/v1/notificacoes/me') return paged([])
    if (path === '/api/v1/integracoes/google-agenda/status') return send(google)
    if (path === '/api/v1/integracoes/google-agenda') { google = { ...google, conectado: false, sincronizacaoAtiva: false, falhas: 0 }; return empty() }
    if (path === '/api/v1/integracoes/google-agenda/reprocessamento') return empty()
    return send({ detail: 'Recurso indisponível.' }, 404)
  })
  return { writes, reads }
}

for (const perfil of ['ADMIN', 'MEDICO']) {
  test(`${perfil} completes an ended appointment with a bodyless CSRF PATCH`, async ({ page }) => {
    const service = await api(page, { perfil })
    page.on('dialog', dialog => dialog.accept())
    await page.goto('/#/agendamentos/6')
    await page.getByRole('button', { name: 'Concluir consulta', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Consulta concluída.' })).toBeVisible()
    await expect(page.getByRole('definition').filter({ hasText: 'CONCLUIDA' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Concluir consulta', exact: true })).toHaveCount(0)
    expect(service.writes).toEqual([{ path: '/api/v1/agendamentos/6/conclusao', method: 'PATCH', body: null }])
  })
}

test('patients never see completion and third-party appointments remain unavailable', async ({ page }) => {
  await api(page, { perfil: 'PACIENTE' })
  await page.goto('/#/agendamentos/6')
  await expect(page.getByText('Clínica geral', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Concluir consulta' })).toHaveCount(0)
  await page.route('**/api/v1/agendamentos/6', route => route.fulfill({ status: 404, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Consulta indisponível.' }) }))
  await page.getByRole('button', { name: 'Atualizar consulta' }).click()
  await expect(page.getByRole('alert')).toContainText('Consulta indisponível.')
  await expect(page.getByText('Paciente fictício', { exact: true })).toHaveCount(0)
})

test('future appointments cannot be completed', async ({ page }) => {
  await api(page, { overrides: { '/api/v1/agendamentos/6': ({ send }) => send({ ...appointment, inicio: '2099-01-01T10:00:00-03:00', fim: '2099-01-01T10:30:00-03:00' }) } })
  await page.goto('/#/agendamentos/6')
  await expect(page.getByRole('button', { name: 'Reagendar', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Concluir consulta' })).toHaveCount(0)
})

test('Google Agenda callback is consumed, retries and disconnect refresh official state', async ({ page }) => {
  const service = await api(page, { perfil: 'PACIENTE' })
  page.on('dialog', dialog => dialog.accept())
  await page.goto('/?google_agenda=conectado')
  await expect(page.getByRole('heading', { name: 'Google Agenda', exact: true })).toBeVisible()
  await expect(page).toHaveURL(/#\/agenda$/)
  await expect(page).not.toHaveURL(/google_agenda=/)
  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav.getByRole('link', { name: 'Google Agenda', exact: true })).toHaveCount(0)
  await expect(nav).not.toContainText('PACIENTE')
  await expect(nav.getByText('Pessoa fictícia', { exact: true })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Agenda', exact: true })).toHaveAttribute('aria-current', 'page')
  const session = nav.getByRole('group', { name: 'Ações da sessão' })
  expect(await session.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') || button.textContent.trim()))).toEqual(['Abrir caixa de entrada de notificações', 'Sair'])
  await page.getByRole('button', { name: 'Sincronizar Consultas' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Consultas com falha reenviadas' })).toBeVisible()
  await page.getByRole('button', { name: 'Desconectar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Conectar com o Google Agenda', exact: true })).toBeEnabled()
  expect(service.writes.map(item => [item.method, item.body])).toEqual([['POST', null], ['DELETE', null]])
  expect(service.reads.filter(url => url.pathname.endsWith('/google-agenda/status')).length).toBe(3)
})

test('disabled calendar and reconnection have explicit states; connection uses navigation', async ({ page }) => {
  await api(page, { perfil: 'PACIENTE', overrides: { '/api/v1/integracoes/google-agenda/status': ({ send }) => send({ ...connected, disponivel: false, requerReconexao: true }) } })
  await page.goto('/#/integracoes/google-agenda')
  await expect(page.getByRole('button', { name: 'Conectar com o Google Agenda' })).toBeDisabled()
  await expect(page).toHaveURL(/#\/agenda$/)
  await page.route('**/api/v1/integracoes/google-agenda/status', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...connected, conectado: false }) }))
  await page.getByRole('button', { name: 'Atualizar estado' }).click()
  await page.route('**/api/v1/integracoes/google-agenda/conectar', route => {
    expect(route.request().isNavigationRequest()).toBe(true)
    return route.fulfill({ contentType: 'text/html', body: 'Consentimento simulado' })
  })
  await page.getByRole('button', { name: 'Conectar com o Google Agenda', exact: true }).click()
  await expect(page).toHaveURL(/\/api\/v1\/integracoes\/google-agenda\/conectar$/)
})

test('calendar errors are safe and writes are never repeated after a network failure', async ({ page }) => {
  const service = await api(page, { perfil: 'PACIENTE', overrides: { '/api/v1/integracoes/google-agenda/reprocessamento': ({ route }) => route.abort('failed') } })
  await page.goto('/?google_agenda=%3Cscript%3Eprivate%3C/script%3E#/integracoes/google-agenda')
  await expect(page.getByRole('alert')).toContainText('Não foi possível conectar ao Google Agenda.')
  await page.getByRole('button', { name: 'Sincronizar Consultas' }).click()
  await expect(page.getByRole('alert')).toContainText('Não foi possível conectar ao servidor.')
  await expect(page.getByRole('button', { name: 'Sincronizar Consultas' })).toBeEnabled()
  expect(service.writes).toHaveLength(1)
  await expect(page.locator('body')).not.toContainText('<script>private')
})

for (const perfil of ['ADMIN', 'MEDICO']) {
  test(`${perfil} agenda does not request patient calendar integration`, async ({ page }) => {
    const service = await api(page, { perfil })
    await page.goto('/#/agenda')
    await expect(page.getByRole('heading', { name: 'Agenda', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Conectar com o Google Agenda' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Sincronizar Consultas' })).toHaveCount(0)
    expect(service.reads.some(url => url.pathname.includes('/integracoes/google-agenda'))).toBe(false)
  })
}

for (const route of ['/usuarios/8/convites', '/medicos/novo', '/medicos/4/vincular']) {
  test(`patient cannot mount ${route}`, async ({ page }) => {
    const service = await api(page, { perfil: 'PACIENTE' })
    await page.goto('/#' + route)
    await expect(page.getByRole('alert')).toContainText('não tem acesso')
    expect(service.reads.filter(url => url.pathname !== '/api/v1/notificacoes/me')).toHaveLength(0)
    expect(service.writes).toHaveLength(0)
  })
}

test('invite history, generation and revocation use separate operations', async ({ page }) => {
  const service = await api(page)
  page.on('dialog', dialog => dialog.accept())
  await page.goto('/#/usuarios/8/convites')
  await page.getByRole('button', { name: 'Revogar convite' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Convite revogado.' })).toBeVisible()
  await expect(page.getByText('REVOGADO', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Gerar convite' }).click()
  await page.getByRole('dialog', { name: 'Gerar convite', exact: true }).getByRole('button', { name: 'Confirmar emissão', exact: true }).click()
  await expect(page.getByLabel('Link do convite', { exact: true })).toHaveValue('http://localhost:8080/convite/ficticio')
  expect(service.writes.map(item => item.method)).toEqual(['DELETE', 'POST'])
  expect(service.writes.every(item => item.body === null)).toBe(true)
})

test('new doctor is created atomically with personal data, without automatically issuing an invite', async ({ page }) => {
  const service = await api(page)
  await page.goto('/#/medicos/novo')
  await page.getByLabel('Nome completo', { exact: true }).fill('Médica fictícia')
  await page.getByLabel('E-mail Google', { exact: true }).fill('medica@example.com')
  await page.getByLabel('CPF *', { exact: true }).fill('52998224725')
  await page.getByLabel('Data de nascimento *', { exact: true }).fill('1990-05-20')
  await page.getByLabel('CRM', { exact: true }).fill('12345')
  await page.getByLabel('UF do CRM', { exact: true }).fill('SC')
  await page.getByLabel('Especialidade', { exact: true }).fill('Clínica geral')
  await page.getByRole('button', { name: 'Salvar médico' }).click()
  await expect(page.getByRole('link', { name: 'Gerenciar convite', exact: true })).toHaveAttribute('href', '#/usuarios/8/convites')
  expect(service.writes).toHaveLength(1)
  expect(service.writes[0].body).toEqual({ nome: 'Médica fictícia', email: 'medica@example.com', dadosPessoais: { cpf: '52998224725', dataNascimento: '1990-05-20', telefone: null, endereco: null }, crm: '12345', ufCrm: 'SC', especialidade: 'Clínica geral' })
})

test('doctor creation links an eligible account without sending duplicated personal fields', async ({ page }) => {
  const service = await api(page)
  await page.goto('/#/medicos/novo')
  await page.getByRole('combobox', { name: 'Cadastro', exact: true }).selectOption('existing')
  await page.getByRole('combobox', { name: 'Usuário médico', exact: true }).selectOption('9')
  await page.getByLabel('CRM', { exact: true }).fill('54321')
  await page.getByLabel('UF do CRM', { exact: true }).fill('SC')
  await page.getByLabel('Especialidade', { exact: true }).fill('Clínica geral')
  await page.getByRole('button', { name: 'Salvar médico' }).click()
  await expect(page.getByRole('status')).toContainText('Médico cadastrado.')
  expect(service.writes[0].body).toEqual({ usuarioId: 9, crm: '54321', ufCrm: 'SC', especialidade: 'Clínica geral' })
})

test('legacy doctor receives a first account link through PATCH without changing professional data', async ({ page }) => {
  const service = await api(page, { overrides: { '/api/v1/medicos/4': ({ req, send }) => send(req.method() === 'GET' ? { ...doctor, usuarioId: null, email: null } : { ...doctor, usuarioId: 9 }) } })
  await page.goto('/#/medicos/4/vincular')
  await page.getByRole('combobox', { name: 'Usuário médico', exact: true }).selectOption('9')
  await page.getByRole('button', { name: 'Vincular usuário', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Usuário vinculado.')
  expect(service.writes[0]).toEqual({ path: '/api/v1/medicos/4', method: 'PATCH', body: { usuarioId: 9 } })
})

test('doctor details read weekly schedule and show empty availability without administrator calls', async ({ page }) => {
  const service = await api(page, { perfil: 'MEDICO' })
  await page.goto('/#/medicos/4')
  await expect(page.getByText('Segunda · 08:00 às 12:00 · 30 minutos')).toBeVisible()
  await expect(page.getByText('Nenhum horário disponível neste dia.')).toBeVisible()
  expect(service.reads.some(url => url.pathname.endsWith('/bloqueios'))).toBe(false)
  await expect(page.getByRole('button', { name: 'Agendar consulta' })).toHaveCount(0)
})

test('administrative appointment filters use only documented parameters', async ({ page }) => {
  const service = await api(page)
  await page.goto('/#/agendamentos')
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('CANCELADA')
  await page.getByLabel('Data inicial', { exact: true }).fill('2026-11-01')
  await page.getByLabel('Data final', { exact: true }).fill('2026-11-30')
  await page.getByRole('combobox', { name: 'Médico', exact: true }).selectOption('4')
  await page.getByRole('combobox', { name: 'Paciente', exact: true }).selectOption('10')
  await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click()
  await expect.poll(() => service.reads.filter(url => url.pathname === '/api/v1/agendamentos').length).toBe(2)
  const query = service.reads.filter(url => url.pathname === '/api/v1/agendamentos').at(-1).searchParams
  expect(Object.fromEntries(query)).toEqual({ inicio: '2026-11-01', fim: '2026-11-30', medicoId: '4', pacienteId: '10', status: 'CANCELADA', page: '0', size: '100' })
})

test('own appointments send only status and pagination', async ({ page }) => {
  const service = await api(page, { perfil: 'MEDICO' })
  await page.goto('/#/minhas-consultas')
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('CONCLUIDA')
  await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click()
  await expect.poll(() => service.reads.filter(url => url.pathname.endsWith('/agendamentos/me')).length).toBe(2)
  const query = service.reads.filter(url => url.pathname.endsWith('/agendamentos/me')).at(-1).searchParams
  expect(Object.fromEntries(query)).toEqual({ status: 'CONCLUIDA', page: '0', size: '100' })
})

test('appointment history displays the recorded actors in cards and details', async ({ page }) => {
  const historico = [
    { acao: 'AGENDAMENTO', responsavel: { id: 1, nome: 'Administradora fictícia' }, ocorridoEm: '2020-01-01T10:00:00Z' },
    { acao: 'REAGENDAMENTO', responsavel: { id: 5, nome: 'Paciente de exemplo' }, ocorridoEm: '2020-01-01T11:00:00Z' },
    { acao: 'CANCELAMENTO', responsavel: { id: 8, nome: 'Médico de exemplo' }, ocorridoEm: '2020-01-01T12:00:00Z' },
  ]
  const item = { ...appointment, status: 'CANCELADA', historico }
  await api(page, { overrides: {
    '/api/v1/agendamentos': ({ paged }) => paged([item]),
    '/api/v1/agendamentos/6': ({ send }) => send(item),
  } })
  await page.goto('/#/agendamentos')
  await expect(page.getByRole('region', { name: 'Histórico de ações' })).toContainText('Cancelado por Médico de exemplo')
  await page.getByText('Ver histórico de ações', { exact: true }).click()
  await expect(page.getByRole('region', { name: 'Histórico de ações' })).toContainText('Reagendado por Paciente de exemplo')
  await page.getByRole('link', { name: 'Detalhes da consulta', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Histórico de ações' })).toContainText('Agendado por Administradora fictícia')
})

test('invitation history shows issuer and revoker and preserves unknown legacy authors', async ({ page }) => {
  const historico = [
    { acao: 'CONVITE_EMITIDO', responsavel: { id: 2, nome: 'Administradora fictícia' }, ocorridoEm: invite.criadoEm },
    { acao: 'CONVITE_REVOGADO', responsavel: null, ocorridoEm: null },
  ]
  await api(page, { overrides: { '/api/v1/usuarios/8/convites': ({ send }) => send([{ ...invite, status: 'REVOGADO', historico }]) } })
  await page.goto('/#/usuarios/8/convites')
  const history = page.getByRole('region', { name: 'Histórico de ações' })
  await expect(history).toContainText('Convite emitido por Administradora fictícia')
  await expect(history).toContainText('Convite revogado · Responsável não registrado')
  await expect(history).toContainText('Data não registrada')
})

test('unread notification badge follows totalElements and disappears when all are read', async ({ page }) => {
  const notifications = [
    { id: 21, mensagem: 'Aviso fictício um', criadaEm: '2026-11-28T12:00:00Z', lidaEm: null },
    { id: 22, mensagem: 'Aviso fictício dois', criadaEm: '2026-11-28T12:01:00Z', lidaEm: null },
  ]
  const service = await api(page, { overrides: {
    '/api/v1/notificacoes/me': ({ url, send }) => {
      const items = notifications.filter(item => url.searchParams.get('somenteNaoLidas') !== 'true' || !item.lidaEm)
      const size = Number(url.searchParams.get('size'))
      return send({ content: items.slice(0, size), page: 0, size, totalElements: items.length, totalPages: Math.ceil(items.length / size) })
    },
    '/api/v1/notificacoes/21/leitura': ({ empty }) => { notifications[0].lidaEm = '2026-11-28T13:00:00Z'; return empty() },
    '/api/v1/notificacoes/22/leitura': ({ empty }) => { notifications[1].lidaEm = '2026-11-28T13:00:00Z'; return empty() },
  } })
  await page.goto('/')
  const bell = page.getByRole('button', { name: 'Abrir caixa de entrada de notificações', exact: true })
  await expect(bell).toHaveAttribute('title', '2 notificações não lidas.')
  await expect(bell.getByText('2', { exact: true })).toBeVisible()
  expect(service.reads.find(url => url.pathname === '/api/v1/notificacoes/me').searchParams.get('size')).toBe('1')
  await bell.click()
  const inbox = page.getByRole('dialog', { name: 'Caixa de entrada' })
  await inbox.getByRole('button', { name: 'Marcar como lida', exact: true }).first().click()
  await inbox.getByRole('button', { name: 'Fechar caixa de entrada' }).click()
  await expect(bell).toHaveAttribute('title', '1 notificação não lida.')
  await bell.click()
  await inbox.getByRole('button', { name: 'Marcar como lida', exact: true }).click()
  await inbox.getByRole('button', { name: 'Fechar caixa de entrada' }).click()
  await expect(bell).toHaveAttribute('title', 'Nenhuma notificação não lida.')
  await expect(bell.locator('span')).toHaveCount(0)
  expect(service.writes.filter(write => write.path.includes('/notificacoes/')).map(write => [write.method, write.body])).toEqual([['PATCH', null], ['PATCH', null]])
})
