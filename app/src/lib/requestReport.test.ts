import { describe, expect, it } from 'vitest'
import { readFailure } from './requestReport'

const U = 'https://x.supabase.co'
const read = (path: string, status: number, code: string | null = null, method = 'GET', signedOut = false) => readFailure(U + path, method, status, code, signedOut)

describe('which failed requests are reported', () => {
  it('names the part and the error, never what was searched for', () => {
    const f = read('/rest/v1/visible_dreams?search_text=ilike.%25my+secret%25&id=eq.123', 500, '57014')
    expect(f).toEqual({ area: 'visible_dreams', action: 'load', status: 500, code: '57014', signedOut: false })
    expect(read('/rest/v1/dreams', 403, '42501', 'POST')).toMatchObject({ area: 'dreams', action: 'save' })
    expect(read('/functions/v1/transcribe', 502, null, 'POST')).toMatchObject({ area: 'transcribe', action: 'run' })
  })

  it('spots an app that looks signed in but isn’t', () => {
    expect(read('/rest/v1/sleep_logs?select=*', 401, '42501', 'GET', true)?.signedOut).toBe(true)
    expect(read('/rest/v1/rpc/founding_status', 401, null, 'POST', true)?.signedOut).toBe(false)
  })

  it('reports sign-up limits and faults, not wrong passwords or used links', () => {
    expect(read('/auth/v1/signup', 429, 'over_email_send_rate_limit', 'POST')).toMatchObject({ area: 'signup', action: 'sign-in' })
    expect(read('/auth/v1/signup', 500, null, 'POST')).not.toBeNull()
    expect(read('/auth/v1/token?grant_type=password', 400, 'invalid_credentials', 'POST')).toBeNull()
    expect(read('/auth/v1/verify', 403, 'otp_expired', 'POST')).toBeNull()
  })

  it('stays quiet about answers the app expects', () => {
    expect(read('/rest/v1/rpc/send_contact_message', 400, '22023', 'POST')).toBeNull()
    expect(read('/rest/v1/dreams', 409, '23505', 'POST')).toBeNull()
    expect(read('/functions/v1/dream-signs', 429, null, 'POST')).toBeNull()
    expect(read('/rest/v1/dreams', 200)).toBeNull()
  })
})
