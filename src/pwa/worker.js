/* Built by pwa-build.js. Development never registers this template. */
const CACHE_PREFIX = 'agenda-sa-patient-static-'
const CACHE_NAME = CACHE_PREFIX + '__PWA_VERSION__'
const STATIC_FILES = [/* __PWA_ASSETS__ */].flat()
const ALLOWED = new Set(STATIC_FILES)

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    await Promise.all(STATIC_FILES.map(async path => {
      const response = await fetch(new Request(path, { credentials: 'omit', cache: 'reload', redirect: 'error' }))
      if (!response.ok || response.redirected) throw new Error('Arquivo estático indisponível.')
      await cache.put(path, response)
    }))
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data?.type !== 'APPLY_UPDATE') return
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const appWindows = windows.filter(client => new URL(client.url).pathname.startsWith('/app/'))
    if (appWindows.length > 1) {
      event.source?.postMessage({ type: 'UPDATE_BLOCKED' })
      return
    }
    await self.skipWaiting()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  // Never handle API, OAuth, invitations, external origins, query strings or writes.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search) return
  if (request.mode === 'navigate' && ['/app/', '/app/index.html'].includes(url.pathname)) {
    event.respondWith(fetch(new Request(request, { cache: 'no-store' }))
      .catch(() => caches.open(CACHE_NAME).then(cache => cache.match('/app/index.html'))))
    return
  }
  if (!ALLOWED.has(url.pathname) || url.pathname === '/app/index.html') return
  event.respondWith(caches.open(CACHE_NAME).then(async cache => await cache.match(url.pathname) || fetch(request)))
})
