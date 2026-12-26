import { describe, expect, it } from 'vitest'
import { readSavedSession, waitsForSignIn } from './savedSession'

const saved = JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: 1, user: { id: 'u' } })
const rest = 'https://x.supabase.co/rest/v1/dreams'

describe('readSavedSession', () => {
  it('keeps an expired sign-in, which can still be renewed', () => {
    expect(readSavedSession(saved)?.user.id).toBe('u')
  })
  it('refuses anything incomplete', () => {
    for (const raw of [null, '', 'null', '{', '{}', JSON.stringify({ access_token: 'a', user: { id: 'u' } })]) expect(readSavedSession(raw)).toBeNull()
  })
})

describe('waitsForSignIn', () => {
  it('holds back data requests that would go out as a visitor', () => {
    expect(waitsForSignIn(rest, 'Bearer anon', 'anon', saved)).toBe(true)
    expect(waitsForSignIn(rest, null, 'anon', saved)).toBe(true)
  })
  it('lets everything else through', () => {
    expect(waitsForSignIn(rest, 'Bearer a', 'anon', saved)).toBe(false)
    expect(waitsForSignIn('https://x.supabase.co/auth/v1/token', 'Bearer anon', 'anon', saved)).toBe(false)
    expect(waitsForSignIn('https://x.supabase.co/rest/v1/rpc/founding_status', 'Bearer anon', 'anon', null)).toBe(false)
  })
})
