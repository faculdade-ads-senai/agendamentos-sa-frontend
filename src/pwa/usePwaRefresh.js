// @ts-check
import { useEffect, useRef } from 'react'

/** Refresh a page after reconnecting without unmounting its open action form.
 * @param {() => void} refresh
 */
export default function usePwaRefresh(refresh) {
  const callback = useRef(refresh)
  callback.current = refresh
  useEffect(() => {
    /** @type {MutationObserver | null} */
    let observer = null
    const modalOpen = () => document.querySelector('dialog[open], [role="dialog"]') !== null
    const flush = () => {
      if (modalOpen()) return
      observer?.disconnect()
      observer = null
      callback.current()
    }
    const reconnect = () => {
      if (!modalOpen()) { callback.current(); return }
      if (observer) return
      observer = new MutationObserver(flush)
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] })
    }
    window.addEventListener('pwa-data-refresh', reconnect)
    return () => { observer?.disconnect(); window.removeEventListener('pwa-data-refresh', reconnect) }
  }, [])
}
