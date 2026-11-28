// @ts-check
const RETURN_KEY = 'agenda-sa.pwa-return'
const RETURN_TTL = 15 * 60 * 1000

/** @param {string} pathname */
export function isPatientAppPath(pathname) {
  return pathname === '/app' || pathname.startsWith('/app/')
}

/** Only a timestamp is stored: never a user, session, token or arbitrary return URL. */
export function rememberPatientAppReturn() {
  if (!isPatientAppPath(window.location.pathname)) return
  try { sessionStorage.setItem(RETURN_KEY, String(Date.now())) } catch { /* Navigation still works without storage. */ }
}

export function clearPatientAppReturn() {
  try { sessionStorage.removeItem(RETURN_KEY) } catch { /* Storage can be unavailable. */ }
}

/** @param {URL} current @param {string | null} marker @param {number} now */
export function patientReturnUrl(current, marker, now) {
  if (!['/', '/index.html'].includes(current.pathname) || !marker) return null
  const recorded = Number(marker)
  if (!Number.isFinite(recorded) || recorded <= 0 || recorded > now || now - recorded > RETURN_TTL) return null
  const target = new URL('/app/', current.origin)
  for (const key of ['auth_error', 'google_agenda']) {
    const value = current.searchParams.get(key)
    if (value) target.searchParams.set(key, value)
  }
  return target.href
}

export function resumePatientAppReturn() {
  if (!['/', '/index.html'].includes(window.location.pathname)) return false
  let marker = null
  try { marker = sessionStorage.getItem(RETURN_KEY) } catch { /* No persistence required to use the panel. */ }
  clearPatientAppReturn()
  const target = patientReturnUrl(new URL(window.location.href), marker, Date.now())
  if (!target) return false
  window.location.replace(target)
  return true
}

export function openWebPanel() {
  clearPatientAppReturn()
  window.location.assign('/')
}
