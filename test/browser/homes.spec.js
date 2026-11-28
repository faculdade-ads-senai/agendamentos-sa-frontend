import { test, expect } from '@playwright/test'
import { homeApi, homeAppointment } from './home-fixtures.js'

test.use({ timezoneId: 'America/Sao_Paulo' })

test('patient searches real doctors and opens booking with doctor and today already selected', async ({ page }) => {
  const service = await homeApi(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Agendar e consultar' })).toBeVisible()
  const next = page.getByRole('region', { name: 'Próxima consulta' })
  await expect(next).toContainText('Ana Fictícia')
  await expect(next.getByRole('button', { name: 'Cancelar consulta', exact: true })).toBeVisible()
  const search = page.getByRole('region', { name: 'Encontre um médico' })
  await search.getByRole('searchbox', { name: 'Médico ou especialidade' }).fill('ficticia')
  await expect(search.getByRole('article')).toHaveCount(1)
  await expect(search.getByRole('article')).toContainText('Ana Fictícia')
  await search.getByRole('searchbox').fill('')
  await search.getByRole('combobox', { name: 'Especialidade', exact: true }).selectOption('Neurologia')
  await search.getByLabel('Atendimento hoje', { exact: true }).check()
  await search.getByRole('button', { name: 'Ver horários de hoje' }).click()
  const booking = page.getByRole('dialog', { name: 'Agendar consulta', exact: true })
  await expect(booking.getByRole('combobox', { name: 'Especialidade' })).toHaveValue('2')
  await booking.getByRole('button', { name: '14:00', exact: true }).click()
  await booking.getByRole('button', { name: 'Enviar agendamento', exact: true }).click()
  await expect(booking.getByRole('status')).toContainText('Consulta agendada com sucesso.')
  expect(service.requests.find(item => item.pathname === '/api/v1/medicos/2/horarios-disponiveis').params.data).toBe('2026-11-28')
  expect(service.requests.find(item => item.method === 'POST').body).toEqual({ medicoId: 2, inicio: '2026-11-28T14:00:00-03:00' })
  await booking.getByRole('button', { name: 'Concluir', exact: true }).click()
  await expect(next).toContainText('Bruno de Exemplo')
  await expect(page.getByText('Profissional Inativo', { exact: true })).toHaveCount(0)
})

test('patient history reuses the same doctor without inventing a clinical return type', async ({ page }) => {
  const past = { ...homeAppointment(2, '2026-11-27T09:00:00-03:00', 'CONCLUIDA', 2), historico: [{ acao: 'CONCLUSAO', responsavel: { id: 9, nome: 'Bruno de Exemplo' }, ocorridoEm: '2026-11-27T09:31:00-03:00' }] }
  await homeApi(page, { appointments: [homeAppointment(1, '2026-11-29T13:00:00-03:00'), past] })
  await page.goto('/')
  const history = page.getByRole('region', { name: 'Histórico recente' })
  await expect(history).toContainText('Concluído por Bruno de Exemplo')
  await history.getByRole('button', { name: 'Agendar novamente' }).click()
  const booking = page.getByRole('dialog', { name: 'Agendar consulta' })
  await expect(booking.getByRole('combobox', { name: 'Especialidade' })).toHaveValue('2')
  await expect(booking.getByText('Escolha o dia', { exact: true })).toBeVisible()
})

test('patient next appointment respects the 24 hour deadline', async ({ page }) => {
  await homeApi(page, { appointments: [homeAppointment(1, '2026-11-29T11:00:00-03:00')] })
  await page.goto('/')
  const next = page.getByRole('region', { name: 'Próxima consulta' })
  await expect(next).toContainText('menos de 24 horas')
  await expect(next.getByRole('button', { name: 'Cancelar consulta' })).toHaveCount(0)
  await expect(next.getByRole('button', { name: 'Reagendar' })).toHaveCount(0)
})

test('patient can cancel from home through the existing mandatory-reason modal', async ({ page }) => {
  const service = await homeApi(page)
  await page.goto('/')
  await page.getByRole('region', { name: 'Próxima consulta' }).getByRole('button', { name: 'Cancelar consulta', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Cancelar consulta', exact: true })
  await modal.getByLabel('Motivo do cancelamento').fill('Solicitação fictícia')
  await modal.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(page.getByText('Você não tem consultas futuras agendadas.')).toBeVisible()
  expect(service.requests.find(item => item.pathname.endsWith('/cancelamento')).body).toEqual({ motivo: 'Solicitação fictícia' })
})

test('patient rescheduling from home keeps the appointment ID and reloads the next appointment', async ({ page }) => {
  const service = await homeApi(page)
  await page.goto('/')
  const next = page.getByRole('region', { name: 'Próxima consulta' })
  await next.getByRole('button', { name: 'Reagendar', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Reagendar consulta', exact: true })
  await modal.getByLabel('Novo dia', { exact: true }).fill('2026-11-30')
  await modal.getByRole('combobox', { name: 'Novo horário' }).selectOption('2026-11-30T14:00:00-03:00')
  await modal.getByLabel('Motivo (opcional)').fill('Ajuste fictício')
  await modal.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(next).toContainText('30/11/2026, 14:00')
  expect(service.requests.find(item => item.pathname.endsWith('/reagendamento'))).toMatchObject({ pathname: '/api/v1/agendamentos/1/reagendamento', body: { inicio: '2026-11-30T14:00:00-03:00', motivo: 'Ajuste fictício' } })
})

test('doctor summary and daily list use Sao Paulo day and preserve overdue scheduled records', async ({ page }) => {
  const service = await homeApi(page, { perfil: 'MEDICO', appointments: [
    homeAppointment(1, '2026-11-28T08:00:00-03:00', 'AGENDADA', 1, 10),
    homeAppointment(2, '2026-11-28T09:00:00-03:00', 'CONCLUIDA', 1, 10),
    homeAppointment(3, '2026-11-28T14:00:00-03:00', 'AGENDADA', 1, 11),
    homeAppointment(4, '2026-11-28T15:00:00-03:00', 'CANCELADA', 1, 12),
    homeAppointment(5, '2026-11-29T01:00:00Z', 'AGENDADA', 1, 11),
    homeAppointment(6, '2026-11-29T09:00:00-03:00', 'AGENDADA', 1, 13),
  ] })
  await page.goto('/')
  const summary = page.getByRole('region', { name: 'Resumo do dia' })
  await expect(summary.locator('dd')).toHaveText(['3', '1', '1', '2'])
  await expect(page.getByRole('region', { name: 'Próximo paciente' })).toContainText('Paciente fictício 11')
  const daily = page.getByRole('region', { name: 'Atendimentos do dia' })
  await expect(daily.getByRole('article')).toHaveCount(5)
  await expect(daily).toContainText('22:00')
  await expect(daily).not.toContainText('Paciente fictício 13')
  await expect(daily.getByRole('button', { name: 'Concluir consulta' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Reagendar', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Agendar consulta', exact: true })).toHaveCount(0)
  expect(service.requests.filter(item => item.pathname.startsWith('/api/v1/usuarios') || item.pathname.startsWith('/api/v1/medicos'))).toHaveLength(0)
})

test('doctor completes an ended appointment from home and refreshes server counts', async ({ page }) => {
  const service = await homeApi(page, { perfil: 'MEDICO', appointments: [homeAppointment(1, '2026-11-28T08:00:00-03:00')] })
  page.on('dialog', dialog => dialog.accept())
  await page.goto('/')
  await page.getByRole('region', { name: 'Atendimentos do dia' }).getByRole('button', { name: 'Concluir consulta', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Resumo do dia' }).locator('dd')).toHaveText(['0', '1', '0', '1'])
  expect(service.requests.find(item => item.pathname.endsWith('/conclusao'))).toMatchObject({ method: 'PATCH', body: null })
})

test('doctor alerts reuse private notifications and reading updates the badge', async ({ page }) => {
  const service = await homeApi(page, { perfil: 'MEDICO', notifications: [{ id: 7, agendamentoId: 1, tipo: 'CANCELAMENTO', mensagem: 'Cancelamento fictício.', criadaEm: '2026-11-28T11:00:00-03:00', lidaEm: null }] })
  await page.goto('/')
  const alerts = page.getByRole('region', { name: 'Avisos da agenda' })
  await expect(alerts).toContainText('Cancelamento fictício.')
  await alerts.getByRole('button', { name: 'Marcar como lida' }).click()
  await expect(alerts).toContainText('Nenhum aviso pendente')
  await expect(page.getByRole('button', { name: 'Abrir caixa de entrada de notificações' })).toHaveAttribute('title', 'Nenhuma notificação não lida.')
  expect(service.requests.find(item => item.pathname.endsWith('/7/leitura'))).toMatchObject({ method: 'PATCH', body: null })
})

test('dashboard API failure is not presented as an empty agenda and can be retried', async ({ page }) => {
  const service = await homeApi(page, { perfil: 'MEDICO', failAppointments: true })
  await page.goto('/')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Resumo do dia' })).toHaveCount(0)
  service.recover()
  await page.getByRole('button', { name: 'Atualizar painel' }).click()
  await expect(page.getByRole('region', { name: 'Resumo do dia' })).toBeVisible()
})

test('patient home shows genuine empty states without changing role capabilities', async ({ page }) => {
  await homeApi(page, { appointments: [] })
  await page.goto('/')
  await expect(page.getByText('Você não tem consultas futuras agendadas.')).toBeVisible()
  await expect(page.getByText('Seu histórico de consultas está vazio.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Concluir consulta' })).toHaveCount(0)
})
