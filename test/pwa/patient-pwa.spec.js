import { test, expect, chromium } from '@playwright/test'

async function ready(page) {
  await page.goto('/app/')
  await expect(page.getByRole('heading', { name: 'Agendar e consultar' })).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
  })
}

test.beforeEach(async ({ request }) => { await request.post('/__test/config', { data: {} }) })

test('production manifest, icons and browser installability are valid; panel stays outside the worker', async ({ browserName }, testInfo) => {
  const context = await chromium.launchPersistentContext(testInfo.outputPath('install-profile'), { channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', baseURL: 'http://127.0.0.1:5197' })
  try {
    expect(browserName).toBe('chromium')
    const page = await context.newPage()
    await ready(page)
    const manifest = await page.evaluate(async () => (await fetch('/app/manifest.webmanifest')).json())
    expect(manifest).toMatchObject({ id: '/app/', start_url: '/app/', scope: '/app/', display: 'standalone' })
    expect(manifest.icons.map(item => item.sizes)).toEqual(['192x192', '512x512', '512x512'])
    for (const icon of manifest.icons) {
      expect(await page.evaluate(src => new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(`${image.width}x${image.height}`); image.onerror = reject; image.src = src }), icon.src)).toBe(icon.sizes)
    }
    const cdp = await context.newCDPSession(page)
    const result = await cdp.send('Page.getAppManifest')
    expect(result.errors).toEqual([])
    const installability = await cdp.send('Page.getInstallabilityErrors')
    expect(installability.installabilityErrors).toEqual([])
    const version = await cdp.send('Browser.getVersion')
    await testInfo.attach('installability.json', { body: JSON.stringify({ product: version.product, userAgent: version.userAgent, manifestErrors: result.errors, installabilityErrors: installability.installabilityErrors }), contentType: 'application/json' })
    await page.goto('/')
    expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull()
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(0)
  } finally { await context.close() }
})

for (const perfil of ['ADMIN', 'MEDICO']) {
  test(`${perfil} cannot mount patient modules and can open the unchanged web panel`, async ({ page, request }) => {
    await request.post('/__test/config', { data: { perfil } })
    await page.goto('/app/#/usuarios')
    await expect(page.getByRole('heading', { name: 'Aplicativo exclusivo para pacientes' })).toBeVisible()
    const before = await (await request.get('/__test/state')).json()
    expect(before.requests.map(item => item.path)).toEqual(['/api/v1/auth/me'])
    await page.getByRole('button', { name: 'Abrir painel web' }).click()
    await expect(page).toHaveURL(/:\d+\/$/)
    await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeVisible()
  })
}

test('existing Google navigation returns from the fixed root into the app without persisting identity', async ({ page, request }) => {
  await request.post('/__test/config', { data: { perfil: null } })
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Entrar com Google' }).click()
  await expect(page).toHaveURL(/\/app\/$/)
  await expect(page.getByRole('heading', { name: 'Agendar e consultar' })).toBeVisible()
  expect(await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }))).toEqual({ local: [], session: [] })
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible()
  const state = await (await request.get('/__test/state')).json()
  expect(state.requests.find(item => item.path.endsWith('/logout'))).toMatchObject({ method: 'POST', csrf: 'pwa-test-csrf' })
})

test('OAuth and invitation errors survive the root return and are consumed safely', async ({ page, request }) => {
  await request.post('/__test/config', { data: { perfil: null, oauthError: 'invite_invalid' } })
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Entrar com Google' }).click()
  await expect(page).toHaveURL(/\/app\/$/)
  await expect(page.getByRole('alert')).toContainText('Convite inválido ou expirado')
})

test('Google Agenda keeps separate consent and returns to Agenda within the app', async ({ page }) => {
  await ready(page)
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await page.getByRole('button', { name: 'Conectar com o Google Agenda', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/#\/agenda$/)
  await expect(page.getByRole('status').filter({ hasText: 'Google Agenda conectado' })).toBeVisible()
})

test('offline reload opens the generic block and the cache contains only public static files', async ({ page, context, request }) => {
  await ready(page)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('alertdialog', { name: 'Sem conexão com a internet' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Agendar e consultar' })).toHaveCount(0)
  const cached = await page.evaluate(async () => {
    const keys = []
    for (const name of await caches.keys()) for (const key of await (await caches.open(name)).keys()) keys.push(new URL(key.url).pathname)
    return keys
  })
  expect(cached).toContain('/app/index.html')
  expect(cached.every(path => path === '/app/index.html' || path === '/app/manifest.webmanifest' || path.startsWith('/app/icons/') || path.startsWith('/assets/'))).toBe(true)
  await context.setOffline(false)
  await expect(page.getByRole('heading', { name: 'Agendar e consultar' })).toBeVisible()
  await context.setOffline(true)
  await request.get('/__test/expire')
  await context.setOffline(false)
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible()
})

test('API failure is never an authenticated offline fallback', async ({ page, request }) => {
  await ready(page)
  await request.post('/__test/config', { data: { failMe: true } })
  await page.reload()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Agendar e consultar' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Verificar sessão novamente' })).toBeVisible()
})

test('updates wait for the user and protect a changed form before reloading', async ({ page, request }) => {
  await ready(page)
  await page.getByRole('link', { name: 'Meu cadastro', exact: true }).click()
  await page.getByLabel('Telefone (opcional, com código do país)').fill('+5548999999999')
  await request.get('/__test/update')
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/app/')).update())
  const update = page.getByRole('button', { name: 'Atualizar aplicativo', exact: true })
  await expect(update).toBeVisible()
  await update.click()
  await expect(page.getByRole('status').filter({ hasText: 'Conclua ou feche' })).toBeVisible()
  await expect(page.getByLabel('Telefone (opcional, com código do país)')).toHaveValue('+5548999999999')
  await page.getByRole('link', { name: 'Início', exact: true }).click()
  await update.click()
  await expect(page.getByRole('heading', { name: 'Agendar e consultar' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Atualizar aplicativo', exact: true })).toHaveCount(0)
})

test('update refuses to interrupt another app window', async ({ page, context, request }) => {
  await ready(page)
  const other = await context.newPage()
  await ready(other)
  await request.get('/__test/update')
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/app/')).update())
  await page.getByRole('button', { name: 'Atualizar aplicativo', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Feche as outras janelas' })).toBeVisible()
  await other.close()
  await page.getByRole('button', { name: 'Atualizar aplicativo', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Atualizar aplicativo', exact: true })).toHaveCount(0)
})

test('reconnection waits for the server and rechecks role before releasing the application', async ({ page, context, request }) => {
  await ready(page)
  await context.setOffline(true)
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await request.post('/__test/config', { data: { failMe: true } })
  await context.setOffline(false)
  await expect(page.getByRole('alertdialog', { name: 'Não foi possível retomar o acesso' })).toBeVisible()
  await request.post('/__test/config', { data: { perfil: 'MEDICO' } })
  await page.getByRole('button', { name: 'Verificar conexão' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Aplicativo exclusivo para pacientes' })).toBeVisible()
})

test('reconnection preserves booking but clears a selected slot that the server no longer offers', async ({ page, context, request }) => {
  await ready(page)
  const search = page.getByRole('region', { name: 'Encontre um médico' })
  await search.getByLabel('Atendimento hoje', { exact: true }).check()
  await search.getByRole('button', { name: 'Ver horários de hoje' }).click()
  const booking = page.getByRole('dialog', { name: 'Agendar consulta', exact: true })
  await booking.getByRole('button', { name: '14:00', exact: true }).click()
  await context.setOffline(true)
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await request.get('/__test/no-slots')
  await context.setOffline(false)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(booking).toBeVisible()
  await expect(booking.getByRole('alert')).toContainText('não está mais disponível')
  await expect(booking.getByRole('button', { name: 'Enviar agendamento', exact: true })).toBeDisabled()
  const state = await (await request.get('/__test/state')).json()
  expect(state.requests.filter(item => item.method !== 'GET')).toEqual([])
})

test('patient app renders within a mobile viewport and offers installation guidance', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await ready(page)
  const controls = page.getByRole('region', { name: 'Aplicativo do paciente', exact: true })
  await expect(controls).toBeVisible()
  const help = controls.getByText('Como instalar o aplicativo', { exact: true })
  if (await help.count()) await help.click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('pwa-mobile.png') })
})

test('update cannot interrupt an API write outside a form', async ({ page, request }) => {
  await request.post('/__test/config', { data: { connected: true, delayWrite: true } })
  await ready(page)
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await request.get('/__test/update')
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/app/')).update())
  const update = page.getByRole('button', { name: 'Atualizar aplicativo', exact: true })
  await expect(update).toBeVisible()
  page.on('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Desconectar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Enviando…', exact: true })).toBeVisible()
  await update.click()
  await expect(page.getByRole('status').filter({ hasText: 'Aguarde a operação' })).toBeVisible()
  await request.get('/__test/release')
  await expect(page.getByRole('status').filter({ hasText: 'Google Agenda desconectado.' })).toBeVisible()
  await update.click()
  await expect(update).toHaveCount(0)
})

test('installation button opens the browser prompt only after an explicit user action', async ({ page }) => {
  await ready(page)
  await page.evaluate(() => {
    window.testPromptCount = 0
    const event = new Event('beforeinstallprompt', { cancelable: true })
    Object.assign(event, { prompt: async () => { window.testPromptCount += 1 }, userChoice: Promise.resolve({ outcome: 'dismissed' }) })
    window.dispatchEvent(event)
  })
  const install = page.getByRole('button', { name: 'Instalar aplicativo', exact: true })
  await expect(install).toBeVisible()
  expect(await page.evaluate(() => window.testPromptCount)).toBe(0)
  await install.click()
  expect(await page.evaluate(() => window.testPromptCount)).toBe(1)
  await expect(install).toHaveCount(0)
})

test('reconnection does not discard an appointment action nested in a refreshed dashboard', async ({ page, context, request }) => {
  await request.post('/__test/config', { data: { appointments: [{ id: 1, inicio: '2035-01-01T14:00:00-03:00', fim: '2035-01-01T14:30:00-03:00', status: 'AGENDADA', medico: { id: 1, nome: 'Ana Fictícia', especialidade: 'Cardiologia' }, paciente: { id: 3, nome: 'Pessoa de teste' } }] } })
  await ready(page)
  await page.getByRole('region', { name: 'Próxima consulta' }).getByRole('button', { name: 'Cancelar consulta', exact: true }).click()
  const action = page.getByRole('dialog', { name: 'Cancelar consulta', exact: true })
  await action.getByLabel('Motivo do cancelamento', { exact: true }).fill('Motivo fictício ainda em preenchimento')
  await context.setOffline(true)
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await context.setOffline(false)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(action.getByLabel('Motivo do cancelamento', { exact: true })).toHaveValue('Motivo fictício ainda em preenchimento')
  const state = await (await request.get('/__test/state')).json()
  expect(state.requests.filter(item => item.method !== 'GET')).toEqual([])
})
