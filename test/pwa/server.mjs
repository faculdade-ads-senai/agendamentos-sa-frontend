// Local test server only: never included in the production build.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'

const root = resolve('dist')
let state
const reset = () => { state = { perfil: 'PACIENTE', failMe: false, connected: false, revision: 0, requests: [], slots: true } }
reset()
const doctor = { id: 1, usuarioId: 8, nome: 'Ana Fictícia', especialidade: 'Cardiologia', crm: '100', ufCrm: 'SC', ativo: true }
const user = () => ({ id: 3, nome: 'Pessoa de teste', perfil: state.perfil, ativo: true, cadastroCompleto: true })
const pageOf = content => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 })
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:5197')
  const send = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)) }
  if (url.pathname === '/__test/config' && req.method === 'POST') {
    let body = ''
    for await (const chunk of req) body += chunk
    reset()
    Object.assign(state, JSON.parse(body || '{}'))
    return send({ ok: true })
  }
  if (url.pathname === '/__test/state') return send(state)
  if (url.pathname === '/__test/update') { state.revision += 1; return send({ revision: state.revision }) }
  if (url.pathname === '/__test/expire') { state.perfil = null; return send({ ok: true }) }
  if (url.pathname === '/__test/no-slots') { state.slots = false; return send({ ok: true }) }
  if (url.pathname === '/__test/release') { state.releaseWrite?.(); return send({ ok: true }) }
  if (url.pathname === '/oauth2/authorization/google' || url.pathname.startsWith('/convite/')) {
    state.perfil = state.oauthError ? null : 'PACIENTE'
    res.writeHead(302, { Location: state.oauthError ? `/?auth_error=${state.oauthError}` : '/', 'Cache-Control': 'no-store' })
    return res.end()
  }
  if (url.pathname.startsWith('/api/v1/')) {
    state.requests.push({ path: url.pathname, method: req.method, csrf: req.headers['x-csrf-token'] || null })
    if (url.pathname === '/api/v1/auth/me') return send(state.failMe ? {} : state.perfil ? user() : {}, state.failMe ? 503 : state.perfil ? 200 : 401)
    if (url.pathname === '/api/v1/auth/csrf') return send({ headerName: 'X-CSRF-TOKEN', token: 'pwa-test-csrf' })
    if (!state.perfil) return send({}, 401)
    if (req.method !== 'GET' && req.headers['x-csrf-token'] !== 'pwa-test-csrf') return send({}, 403)
    if (url.pathname === '/api/v1/auth/logout') { state.perfil = null; res.writeHead(204, { 'Cache-Control': 'no-store' }); return res.end() }
    if (url.pathname === '/api/v1/medicos') return send(pageOf([doctor]))
    if (url.pathname === '/api/v1/agendamentos/me') return send(pageOf(state.appointments || []))
    if (url.pathname === '/api/v1/notificacoes/me') return send(pageOf([]))
    if (url.pathname.endsWith('/horarios-disponiveis')) return send(state.slots ? [{ inicio: `${url.searchParams.get('data')}T14:00:00-03:00`, fim: `${url.searchParams.get('data')}T14:30:00-03:00` }] : [])
    if (url.pathname === '/api/v1/integracoes/google-agenda/conectar') {
      state.connected = true
      res.writeHead(302, { Location: '/?google_agenda=conectado', 'Cache-Control': 'no-store' })
      return res.end()
    }
    if (url.pathname === '/api/v1/integracoes/google-agenda/status') return send({ disponivel: true, conectado: state.connected, sincronizacaoAtiva: state.connected, requerReconexao: false, falhas: 0 })
    if (url.pathname === '/api/v1/integracoes/google-agenda' && req.method === 'DELETE') {
      if (state.delayWrite) await new Promise(resolve => { state.releaseWrite = resolve })
      state.connected = false
      res.writeHead(204, { 'Cache-Control': 'no-store' })
      return res.end()
    }
    if (url.pathname === '/api/v1/usuarios/me' && req.method === 'GET') return send(user())
    if (url.pathname === '/api/v1/usuarios/me/dados-pessoais') return send({ ...user(), cpf: null, dataNascimento: null, telefone: null, endereco: null, cadastroCompleto: false })
    return send({}, 404)
  }
  const pathname = url.pathname === '/' ? '/index.html' : url.pathname === '/app' || url.pathname === '/app/' ? '/app/index.html' : url.pathname
  const path = resolve(root, `.${decodeURIComponent(pathname)}`)
  if (!path.startsWith(root + sep)) return send({}, 404)
  try {
    let data = await readFile(path)
    if (pathname === '/app/sw.js' && state.revision) data = Buffer.from(data.toString().replace(/CACHE_PREFIX \+ '([a-f0-9]+)'/, `CACHE_PREFIX + '$1-test${state.revision}'`))
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
    res.end(data)
  } catch { send({}, 404) }
}).listen(5197, '127.0.0.1')
