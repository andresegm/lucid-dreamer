import { useSyncExternalStore } from 'react'

/** No connection, as opposed to the server refusing. */
export function isOfflineError(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  return /failed to fetch|networkerror|network request failed|load failed|network connection/i.test(msg)
}

function subscribe(changed: () => void) {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

/** The device says it has no connection. False doesn't promise there is one. */
export const useOffline = () => useSyncExternalStore(subscribe, () => !navigator.onLine)

/** Rejects as a lost connection when `work` takes longer than `ms`: bad signal often hangs instead of failing. */
export function withinTime<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Failed to fetch: no answer in time')), ms) })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}
