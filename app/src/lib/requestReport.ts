import { reportProblem } from './monitoring'

/** A request the server refused or failed. Never holds dream text, search terms, emails or ids. */
export interface Failure {
  /** Table, function or sign-in step, such as sleep_logs */
  area: string
  action: 'load' | 'save' | 'delete' | 'sign-in' | 'run'
  status: number
  code: string | null
  /** Sent as a visitor by a page that needs an account: the app looks signed in but isn't */
  signedOut: boolean
}

/** Answers the app expects and explains on screen: invalid form, password needed again, already saved, account gone */
const EXPECTED = ['22023', '28000', '23505', '23503']

export function readFailure(url: string, method: string, status: number, code: string | null, signedOut: boolean): Failure | null {
  if (status < 400) return null
  const [, service, rest] = /\/(rest|auth|functions)\/v1\/([\w/-]+)/.exec(url) ?? []
  if (!service) return null
  const rpc = rest.startsWith('rpc/')
  const area = rpc ? rest.slice(4).split('/')[0] : rest.split('/')[0]
  // Wrong passwords and used links are everyday. A limit that was hit, or a server fault, stops people signing up.
  if (service === 'auth') return status === 429 || status >= 500 ? { area, action: 'sign-in', status, code, signedOut: false } : null
  // Daily limit, too few dreams, recording too long
  if (service === 'functions') return [413, 422, 429].includes(status) ? null : { area, action: 'run', status, code, signedOut: false }
  if (code && EXPECTED.includes(code)) return null
  const m = method.toUpperCase()
  const action = rpc ? 'run' : m === 'GET' || m === 'HEAD' ? 'load' : m === 'DELETE' ? 'delete' : 'save'
  return { area, action, status, code, signedOut: signedOut && !rpc && status === 401 }
}

const reported = new Set<string>()

/** Once per kind for each visit, so a page that keeps retrying sends one report */
function report(f: Failure) {
  const key = f.signedOut ? 'signed-out' : [f.area, f.action, f.status, f.code].join(' ')
  if (reported.has(key)) return
  reported.add(key)
  reportProblem(
    f.signedOut ? 'Looks signed in, but requests go out signed out' : `Request failed: ${f.action} ${f.area} (${f.status}${f.code ? ` ${f.code}` : ''})`,
    { area: f.area, action: f.action, status: String(f.status), code: f.code ?? 'none' },
    key,
  )
}

/** Database errors carry a short code. Their message can quote what someone wrote, so it is never read. */
async function errorCode(res: Response): Promise<string | null> {
  try {
    const code = ((await res.json()) as { code?: unknown; error_code?: unknown } | null)
    const c = String(code?.error_code ?? code?.code ?? '')
    return /^\w{3,40}$/.test(c) ? c : null
  } catch { return null }
}

/** fetch, plus a report when the server says no. Being offline isn't reported: that throws before there is an answer. */
export function reportingFetch(anonKey?: string): typeof fetch {
  return async (input, init) => {
    const res = await fetch(input, init)
    if (!res.ok) {
      const copy = res.clone()
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
      const sent = new Headers(init?.headers).get('authorization')
      void errorCode(copy).then((code) => {
        const f = readFailure(url, method, res.status, code, !sent || sent === `Bearer ${anonKey}`)
        if (f) report(f)
      })
    }
    return res
  }
}
