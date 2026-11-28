// @ts-check
import { useEffect, useState } from 'react'
import usePwaRefresh from '../pwa/usePwaRefresh.js'

/**
 * Cada consumidor fornece uma função estável (useCallback ou serviço sem argumentos).
 * @template T
 * @param {() => Promise<T>} fetchResource
 */
export default function useResource(fetchResource) {
  const [data, setData] = useState(/** @type {T | null} */ (null))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  usePwaRefresh(() => setRevision(value => value + 1))
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setData(null)
    fetchResource().then(value => { if (active) setData(value) })
      .catch(problem => { if (active) setError(problem.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchResource, revision])
  return { data, loading, error, reload: () => setRevision(value => value + 1) }
}
