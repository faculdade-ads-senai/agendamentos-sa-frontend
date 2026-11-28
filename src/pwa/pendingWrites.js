// @ts-check
let pending = 0

export const hasPendingWrites = () => pending > 0

/**
 * Observes only a count in memory; transport, errors and retries remain unchanged.
 * @template {(...args: any[]) => Promise<any>} T
 * @param {T} send
 * @returns {T}
 */
export function trackWrites(send) {
  return /** @type {T} */ (async (...args) => {
    const write = !['GET', 'HEAD', 'OPTIONS'].includes((args[1]?.method || 'GET').toUpperCase())
    if (write) pending += 1
    try { return await send(...args) }
    finally { if (write) pending -= 1 }
  })
}
