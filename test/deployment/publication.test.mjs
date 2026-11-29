import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request as httpRequest } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
import { once } from 'node:events'
import { buildVercel } from '../../scripts/build-vercel.mjs'
import { backendOrigin } from '../../scripts/vercel-config.mjs'

let backend, edge, origin, config, staticRoot
const calls = []
const json = (response, data, status = 200) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(data)) }

before(async () => {
  const output = await buildVercel({
    env: { ...process.env, BACKEND_ORIGIN: 'https://api.example.test', VITE_API_BASE_URL: '', VITE_USE_MOCK: 'false' },
    outputDirectory: 'test-results/deployment-build',
  })
  staticRoot = resolve(output, 'static')
  config = JSON.parse(await readFile(resolve(output, 'config.json'), 'utf8'))
  backend = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    calls.push({ method: req.method, url: req.url, cookie: req.headers.cookie, csrf: req.headers['x-csrf-token'], body })
    if (req.url.startsWith('/oauth2/')) {
      res.writeHead(302, { Location: 'https://accounts.google.com/example', 'Set-Cookie': 'JSESSIONID=fictitious; Path=/; HttpOnly; Secure; SameSite=Lax' })
      return res.end()
    }
    if (req.url.startsWith('/login/oauth2/') || req.url.startsWith('/convite/')) {
      res.writeHead(302, { Location: '/?auth_error=invite_invalid' })
      return res.end()
    }
    if (req.url.includes('indisponivel')) return json(res, { detail: 'Indisponível' }, 503)
    if (req.method === 'POST') { res.writeHead(204); return res.end() }
    return json(res, { ok: true })
  })
  backend.listen(0, '127.0.0.1')
  await once(backend, 'listening')

  // Emulates the documented Build Output routing rules; this is not the Vercel edge.
  edge = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://edge.example.test')
    const headers = {}
    async function serve(pathname) {
      const file = resolve(staticRoot, `.${pathname}`)
      if (!file.startsWith(staticRoot + sep)) return false
      try {
        if (!(await stat(file)).isFile()) return false
        const mime = config.overrides?.[pathname.slice(1)]?.contentType || ({ '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' })[extname(file)] || 'application/octet-stream'
        res.writeHead(200, { ...headers, 'Content-Type': mime }); res.end(await readFile(file)); return true
      } catch { return false }
    }
    for (const route of config.routes) {
      if (route.handle === 'filesystem') { if (await serve(url.pathname)) return; continue }
      const matched = new RegExp(route.src).test(url.pathname)
      if (!matched) continue
      Object.assign(headers, route.headers)
      if (route.continue) continue
      if (route.status) { res.writeHead(route.status, headers); return res.end() }
      const destination = url.pathname.replace(new RegExp(route.src), route.dest)
      if (destination.startsWith('https://')) {
        const target = new URL(destination)
        const upstream = httpRequest({ host: '127.0.0.1', port: backend.address().port, path: target.pathname + url.search, method: req.method, headers: req.headers }, response => {
          res.writeHead(response.statusCode, { ...response.headers, ...headers })
          response.pipe(res)
        })
        upstream.on('error', () => { res.writeHead(502, headers); res.end() })
        req.pipe(upstream)
        return
      }
      if (await serve(destination)) return
      res.writeHead(404, headers); return res.end()
    }
    res.writeHead(404); res.end()
  })
  edge.listen(0, '127.0.0.1')
  await once(edge, 'listening')
  origin = `http://127.0.0.1:${edge.address().port}`
})

after(async () => {
  for (const server of [edge, backend]) {
    if (!server) continue
    await new Promise((done, reject) => { server.close(error => error ? reject(error) : done()); server.closeAllConnections() })
  }
})

test('deployment refuses an unset, non-HTTPS or credential-bearing API origin and proxy loops', () => {
  for (const value of [undefined, '', 'http://localhost:8080', 'https://name:password@api.example.test', 'https://api.example.test/api/v1', 'https://api.example.test/?token=fake', 'https://api.example.test/#fragment']) assert.throws(() => backendOrigin(value))
  assert.throws(() => backendOrigin('https://app.example.test', ['app.example.test']))
  assert.equal(backendOrigin('https://api.example.test/'), 'https://api.example.test')
})

test('deployment refuses mocks, external browser API bases and output outside generated directories', async () => {
  const env = { ...process.env, BACKEND_ORIGIN: 'https://api.example.test', VITE_API_BASE_URL: '', VITE_USE_MOCK: 'false' }
  await assert.rejects(buildVercel({ env: { ...env, VITE_USE_MOCK: 'true' } }), /VITE_USE_MOCK=false/)
  await assert.rejects(buildVercel({ env: { ...env, VITE_API_BASE_URL: 'https://api.example.test' } }), /VITE_API_BASE_URL vazia/)
  await assert.rejects(buildVercel({ env, outputDirectory: '../outside-workspace' }), /Diretório de saída inválido/)
})

test('API writes preserve query, cookie, CSRF, body and empty 204 response', async () => {
  const response = await fetch(`${origin}/api/v1/agendamentos?origem=teste`, { method: 'POST', headers: { Cookie: 'JSESSIONID=fictitious', 'X-CSRF-TOKEN': 'fictitious-csrf', 'Content-Type': 'application/json' }, body: '{"medicoId":1}' })
  assert.equal(response.status, 204)
  assert.equal(await response.text(), '')
  assert.deepEqual(calls.at(-1), { method: 'POST', url: '/api/v1/agendamentos?origem=teste', cookie: 'JSESSIONID=fictitious', csrf: 'fictitious-csrf', body: '{"medicoId":1}' })
  assert.match(response.headers.get('cache-control'), /no-store/)
  assert.equal(response.headers.get('vercel-cdn-cache-control'), 'no-store')
})

test('login proxy preserves OAuth redirect and session cookie attributes', async () => {
  const response = await fetch(`${origin}/oauth2/authorization/google`, { redirect: 'manual' })
  assert.equal(response.status, 302)
  assert.equal(response.headers.get('location'), 'https://accounts.google.com/example')
  assert.equal(response.headers.get('set-cookie'), 'JSESSIONID=fictitious; Path=/; HttpOnly; Secure; SameSite=Lax')
})

test('OIDC callback, Calendar and invitations reach the API without an HTML fallback', async () => {
  for (const path of ['/login/oauth2/code/google?state=fake&code=fake', '/api/v1/integracoes/google-agenda/status', '/convite/fictitious']) {
    const response = await fetch(origin + path, { redirect: 'manual' })
    assert.equal(calls.at(-1).url, path)
    assert.ok([200, 302].includes(response.status))
    assert.match(response.headers.get('cache-control'), /no-store/)
  }
  const unavailable = await fetch(`${origin}/api/v1/indisponivel`)
  assert.equal(unavailable.status, 503)
  assert.deepEqual(await unavailable.json(), { detail: 'Indisponível' })
})

test('panel and patient app serve their own HTML and service worker stays under /app', async () => {
  assert.equal(config.version, 3)
  const root = await fetch(origin + '/')
  const app = await fetch(origin + '/app/')
  assert.doesNotMatch(await root.text(), /rel="manifest"/)
  assert.match(await app.text(), /\/app\/manifest.webmanifest/)
  const worker = await fetch(origin + '/app/sw.js')
  assert.match(worker.headers.get('content-type'), /javascript/)
  assert.equal(worker.headers.get('cache-control'), 'no-cache')
  assert.match(await worker.text(), /agenda-sa-patient-static-/)
  const manifest = await fetch(origin + '/app/manifest.webmanifest')
  assert.equal(manifest.headers.get('content-type'), 'application/manifest+json')
  assert.equal((await manifest.json()).scope, '/app/')
})

test('versioned assets are immutable and missing files never return the application HTML', async () => {
  const html = await (await fetch(origin + '/app/')).text()
  const asset = /src="(\/assets\/[^\"]+\.js)"/.exec(html)[1]
  const response = await fetch(origin + asset)
  assert.match(response.headers.get('cache-control'), /immutable/)
  for (const path of ['/assets/missing.js', '/app/missing.js', '/app/missing.webmanifest', '/application']) {
    const missing = await fetch(origin + path)
    assert.equal(missing.status, 404)
    assert.doesNotMatch(await missing.text(), /id="root"/)
  }
})
