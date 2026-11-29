import { test, expect } from '@playwright/test'

const admin = { id: 1, nome: 'Admin fictício', email: 'admin@example.com', perfil: 'ADMIN', ativo: true, master: true, ativadoEm: '2026-01-01T12:00:00Z' }
const recipients = [
  { id: 2, nome: 'Primeira pessoa', email: 'primeira@example.com' },
  { id: 3, nome: 'Segunda pessoa', email: 'segunda@example.com' },
].map(person => ({ ...person, perfil: 'PACIENTE', ativo: true, master: false, ativadoEm: null, statusCadastro: 'PENDENTE' }))

async function api(page) {
  const writes = []
  const invite = id => ({ id: id + 10, usuarioId: id, administradorId: 1, criadoEm: '2026-11-01T12:00:00Z', expiraEm: '2099-12-01T12:00:00Z', status: 'PENDENTE', historico: [], link: `https://agenda.example/convite/ficticio-${id}` })
  const existing = new Map([[2, invite(2)]])
  let failure = false
  // A browser may suppress native confirmations and return false without a dialog.
  await page.addInitScript(() => { window.confirm = () => false })
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname, method = request.method()
    const send = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path === '/api/v1/auth/me') return send(admin)
    if (path === '/api/v1/auth/csrf') return send({ headerName: 'X-CSRF-TOKEN', token: 'fictitious-csrf' })
    if (path === '/api/v1/notificacoes/me') return send({ content: [], page: 0, size: 1, totalElements: 0, totalPages: 0 })
    if (path === '/api/v1/usuarios') return send({ content: recipients, page: 0, size: 20, totalElements: 2, totalPages: 1 })
    const user = /^\/api\/v1\/usuarios\/([23])$/.exec(path)
    if (user) return send(recipients.find(person => person.id === Number(user[1])))
    const invites = /^\/api\/v1\/usuarios\/([23])\/convites$/.exec(path)
    if (invites) {
      const id = Number(invites[1])
      if (method === 'GET') return send(existing.has(id) ? [{ ...existing.get(id), link: null }] : [])
      expect(method).toBe('POST')
      expect(request.postData()).toBeNull()
      expect(request.headers()['x-csrf-token']).toBe('fictitious-csrf')
      writes.push(id)
      if (failure) return send({ detail: 'Convite indisponível para esta operação.' }, 409)
      existing.set(id, invite(id))
      return send(existing.get(id), 201)
    }
    return send({ detail: 'Recurso indisponível.' }, 404)
  })
  return { writes, reject: () => { failure = true }, recover: () => { failure = false } }
}

test('different users receive invites even when native confirmations are suppressed', async ({ page }) => {
  const service = await api(page)
  await page.goto('/#/usuarios')
  for (const recipient of recipients) {
    await page.getByRole('row').filter({ hasText: recipient.email }).getByRole('button', { name: 'Gerar convite', exact: true }).click()
    const confirmation = page.getByRole('dialog', { name: 'Gerar convite', exact: true })
    await expect(confirmation).toBeVisible()
    await expect(confirmation).toContainText(recipient.nome)
    await expect(confirmation).toContainText('Convites de outros usuários permanecem válidos.')
    expect(service.writes).toHaveLength(recipient.id - 2)
    await confirmation.getByRole('button', { name: 'Confirmar emissão', exact: true }).click()
    await expect(page.getByLabel('Link do convite', { exact: true })).toHaveValue(`https://agenda.example/convite/ficticio-${recipient.id}`)
  }
  expect(service.writes).toEqual([2, 3])
  await page.getByRole('link', { name: 'Convites de Primeira pessoa' }).click()
  await expect(page.getByText('PENDENTE', { exact: true })).toBeVisible()
})

for (const path of ['/#/usuarios', '/#/usuarios/3/convites']) {
  test(`invite confirmation can be cancelled without a write at ${path}`, async ({ page }) => {
    const service = await api(page)
    await page.goto(path)
    await page.getByRole('button', { name: 'Gerar convite', exact: true }).last().click()
    const confirmation = page.getByRole('dialog', { name: 'Gerar convite', exact: true })
    await expect(confirmation).toContainText('Segunda pessoa')
    await confirmation.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await expect(confirmation).toHaveCount(0)
    expect(service.writes).toEqual([])
    await page.getByRole('button', { name: 'Gerar convite', exact: true }).last().click()
    await page.keyboard.press('Escape')
    await expect(confirmation).toHaveCount(0)
    expect(service.writes).toEqual([])
  })

  test(`invite failures are visible and a retry requires confirmation at ${path}`, async ({ page }) => {
    const service = await api(page)
    service.reject()
    await page.goto(path)
    await page.getByRole('button', { name: 'Gerar convite', exact: true }).last().click()
    await page.getByRole('dialog', { name: 'Gerar convite', exact: true }).getByRole('button', { name: 'Confirmar emissão', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Convite indisponível para esta operação.')
    expect(service.writes).toEqual([3])
    service.recover()
    await page.getByRole('button', { name: 'Gerar convite', exact: true }).last().click()
    expect(service.writes).toEqual([3])
    await page.getByRole('dialog', { name: 'Gerar convite', exact: true }).getByRole('button', { name: 'Confirmar emissão', exact: true }).click()
    await expect(page.getByLabel('Link do convite', { exact: true })).toHaveValue('https://agenda.example/convite/ficticio-3')
    expect(service.writes).toEqual([3, 3])
  })
}
