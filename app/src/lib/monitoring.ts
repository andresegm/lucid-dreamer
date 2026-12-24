import * as Sentry from '@sentry/react'

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined

/** URLs can carry dream search terms (?q=) and Supabase filter values, so keep only the path, without entry ids. */
function stripQuery(url: unknown): unknown {
  if (typeof url !== 'string') return url
  return url.replace(/[?#].*$/s, '').replace(/[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/gi, ':id')
}

/** Postgres errors can echo the failing row, which would include dream text. */
function scrubMessage(msg: string): string {
  return msg.replace(/Failing row contains[\s\S]*/i, 'Failing row contains [redacted]').slice(0, 300)
}

export function initMonitoring() {
  if (!dsn || !import.meta.env.PROD) return
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeBreadcrumb(crumb) {
      // Taps are recorded with the button's label, which can be a dream's title or a tag
      if (crumb.category === 'console' || crumb.category?.startsWith('ui.')) return null
      if (crumb.data) {
        crumb.data = { ...crumb.data, url: stripQuery(crumb.data.url), from: stripQuery(crumb.data.from), to: stripQuery(crumb.data.to) }
      }
      return crumb
    },
    beforeSend(event) {
      delete event.extra
      delete event.user
      if (event.request) {
        event.request = { url: stripQuery(event.request.url) as string | undefined }
      }
      if (event.message) event.message = scrubMessage(event.message)
      for (const ex of event.exception?.values ?? []) {
        if (ex.value) ex.value = scrubMessage(ex.value)
      }
      return event
    },
  })
}

/** Something failed without a crash, so Sentry wouldn't hear of it. Pass only names and codes, never what someone wrote. */
export function reportProblem(message: string, tags: Record<string, string>, group: string) {
  Sentry.captureMessage(message, { level: 'error', tags, fingerprint: ['lucid', group] })
}

export const ErrorBoundary = Sentry.ErrorBoundary
