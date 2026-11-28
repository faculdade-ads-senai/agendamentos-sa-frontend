import { test, expect } from '@playwright/test'
import { homeApi } from './home-fixtures.js'

const offlineTitle = 'Sem conexão com a internet'
const offlineDialog = page => page.getByRole('alertdialog', { name: offlineTitle })

for (const perfil of ['ADMIN', 'MEDICO', 'PACIENTE']) {
  test(`${perfil}: offline blocks navigation and keyboard, then restores the existing screen`, async ({ page, context }) => {
    const service = await homeApi(page, { perfil })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible()
    if (perfil !== 'ADMIN') await expect.poll(() => service.requests.some(item => item.pathname === '/api/v1/agendamentos/me')).toBe(true)
    const sessionChecks = service.requests.filter(item => item.pathname === '/api/v1/auth/me').length
    await context.setOffline(true)
    const block = offlineDialog(page)
    await expect(block).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sair', exact: true }).click({ timeout: 300 })).rejects.toThrow()
    await page.keyboard.press('Escape')
    await expect(block).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(block.getByRole('button', { name: 'Verificar conexão' })).toBeFocused()
    await block.getByRole('button', { name: 'Verificar conexão' }).click()
    await expect(block.getByRole('status')).toContainText('ainda informa falta de conexão')
    expect(service.requests.filter(item => item.method !== 'GET')).toHaveLength(0)
    await context.setOffline(false)
    await expect(block).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible()
    expect(service.requests.filter(item => item.pathname === '/api/v1/auth/me')).toHaveLength(sessionChecks)
  })
}

test('offline blocks the top-layer notification inbox and preserves it after reconnecting', async ({ page, context }) => {
  await homeApi(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Abrir caixa de entrada de notificações' }).click()
  const inbox = page.getByRole('dialog', { name: 'Caixa de entrada', exact: true })
  await expect(inbox).toBeVisible()
  await context.setOffline(true)
  await expect(offlineDialog(page)).toBeVisible()
  await expect(inbox.getByRole('button', { name: 'Fechar caixa de entrada' }).click({ timeout: 300 })).rejects.toThrow()
  await page.keyboard.press('Escape')
  await expect(offlineDialog(page)).toBeVisible()
  await context.setOffline(false)
  await expect(offlineDialog(page)).toHaveCount(0)
  await expect(inbox).toBeVisible()
  await inbox.getByRole('button', { name: 'Fechar caixa de entrada' }).click()
  await expect(inbox).toHaveCount(0)
})

test('offline preserves booking selections and Escape cannot close the underlying modal', async ({ page, context }) => {
  const service = await homeApi(page)
  await page.goto('/')
  const search = page.getByRole('region', { name: 'Encontre um médico' })
  await search.getByLabel('Atendimento hoje', { exact: true }).check()
  await search.getByRole('button', { name: 'Ver horários de hoje' }).first().click()
  const booking = page.getByRole('dialog', { name: 'Agendar consulta', exact: true })
  await booking.getByRole('button', { name: '14:00', exact: true }).click()
  await context.setOffline(true)
  await expect(offlineDialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await expect(offlineDialog(page).getByRole('button', { name: 'Verificar conexão' })).toBeFocused()
  await context.setOffline(false)
  await expect(offlineDialog(page)).toHaveCount(0)
  await expect(booking).toBeVisible()
  await expect(booking.getByRole('button', { name: '14:00', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(booking.getByRole('button', { name: '14:00', exact: true })).toBeFocused()
  await expect(booking.getByRole('button', { name: 'Enviar agendamento', exact: true })).toBeEnabled()
  expect(service.requests.filter(item => item.method !== 'GET')).toHaveLength(0)
})

test('initial offline state waits to mount the app and check the session', async ({ page }) => {
  const service = await homeApi(page)
  // Assets stay available so this test isolates startup after the interface has loaded.
  await page.addInitScript(() => {
    window.testConnectionOnline = false
    Object.defineProperty(navigator, 'onLine', { get: () => window.testConnectionOnline })
  })
  await page.goto('/')
  await expect(offlineDialog(page)).toBeVisible()
  expect(service.requests).toHaveLength(0)
  await page.evaluate(() => {
    window.testConnectionOnline = true
    window.dispatchEvent(new Event('online'))
  })
  await expect(offlineDialog(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Agendar e consultar' })).toBeVisible()
  expect(service.requests[0].pathname).toBe('/api/v1/auth/me')
})

test('offline blocks Google login and reconnecting keeps the existing backend navigation', async ({ page, context }) => {
  await page.route('**/api/v1/auth/me', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await page.route('**/oauth2/authorization/google', route => route.fulfill({ contentType: 'text/html', body: 'Backend OAuth navigation' }))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible()
  await context.setOffline(true)
  await expect(offlineDialog(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Entrar com Google' }).click({ timeout: 300 })).rejects.toThrow()
  await context.setOffline(false)
  await expect(offlineDialog(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Entrar com Google' }).click()
  await expect(page).toHaveURL(/\/oauth2\/authorization\/google$/)
})

test('API unavailability keeps the existing retry without reporting an offline device', async ({ page }) => {
  await homeApi(page, { failAppointments: true })
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Próxima consulta' }).getByRole('alert')).toBeVisible()
  await expect(offlineDialog(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible()
})

test('reconnecting never replays a booking that lost its response', async ({ page, context }) => {
  await homeApi(page)
  let attempts = 0
  let pending
  const sent = new Promise(resolve => { pending = resolve })
  let fail
  const disconnect = new Promise(resolve => { fail = resolve })
  await page.route('**/api/v1/agendamentos', async route => {
    attempts += 1
    pending()
    await disconnect
    await route.abort('internetdisconnected')
  })
  await page.goto('/')
  const search = page.getByRole('region', { name: 'Encontre um médico' })
  await search.getByLabel('Atendimento hoje', { exact: true }).check()
  await search.getByRole('button', { name: 'Ver horários de hoje' }).first().click()
  const booking = page.getByRole('dialog', { name: 'Agendar consulta', exact: true })
  await booking.getByRole('button', { name: '14:00', exact: true }).click()
  await booking.getByRole('button', { name: 'Enviar agendamento', exact: true }).click()
  await sent
  await context.setOffline(true)
  await expect(offlineDialog(page)).toBeVisible()
  fail()
  await expect(booking.locator('[role="alert"]')).toContainText('Não foi possível conectar ao servidor')
  await context.setOffline(false)
  await expect(offlineDialog(page)).toHaveCount(0)
  await expect(booking.getByRole('alert')).toBeVisible()
  await expect(booking.getByRole('button', { name: 'Enviar agendamento', exact: true })).toBeDisabled()
  expect(attempts).toBe(1)
})

test('offline screen fits desktop and mobile without horizontal overflow', async ({ page, context }, testInfo) => {
  await homeApi(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Agendar e consultar' })).toBeVisible()
  await context.setOffline(true)
  const block = offlineDialog(page)
  await expect(block).toBeVisible()
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    await expect(block.getByRole('button', { name: 'Verificar conexão' })).toBeInViewport()
    expect(await block.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`offline-${viewport.width}.png`), fullPage: true })
  }
})
