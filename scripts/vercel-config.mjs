export function backendOrigin(value, frontendHosts = []) {
  let url
  try { url = new URL(value) } catch { throw new Error('Configure BACKEND_ORIGIN com a origem HTTPS pública da API no Render.') }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('BACKEND_ORIGIN deve conter apenas uma origem HTTPS, sem credenciais, caminho, query ou fragmento.')
  }
  if (frontendHosts.filter(Boolean).some(host => host.replace(/^https?:\/\//, '').replace(/\/$/, '') === url.host)) {
    throw new Error('BACKEND_ORIGIN deve apontar para a API, e não para o próprio frontend.')
  }
  return url.origin
}

export function vercelOutputConfig(origin) {
  const noStore = { 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'no-store' }
  return {
    version: 3,
    routes: [
      // Proxy all methods before filesystem routing. API failures never become HTML.
      { src: '^/(api(?:/.*)?|oauth2(?:/.*)?|login/oauth2(?:/.*)?|convite(?:/.*)?)$', dest: `${origin}/$1`, headers: noStore },
      { src: '^/app$', status: 308, headers: { Location: '/app/', 'Cache-Control': 'no-cache' } },
      { src: '^/assets/.*$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
      { src: '^/(?:index\\.html)?$', headers: { 'Cache-Control': 'no-cache' }, continue: true },
      { src: '^/app/(?:index\\.html|sw\\.js|manifest\\.webmanifest)?$', headers: { 'Cache-Control': 'no-cache' }, continue: true },
      { src: '^/$', dest: '/index.html' },
      { src: '^/app/$', dest: '/app/index.html' },
      { handle: 'filesystem' },
      { src: '^/.*$', status: 404 },
    ],
    overrides: {
      'app/manifest.webmanifest': { contentType: 'application/manifest+json' },
      'app/sw.js': { contentType: 'application/javascript; charset=utf-8' },
    },
  }
}
