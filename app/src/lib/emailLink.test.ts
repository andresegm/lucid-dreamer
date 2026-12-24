import { describe, expect, it } from 'vitest'
import { readEmailLink } from './emailLink'

describe('readEmailLink', () => {
  it('reads the token from confirmation and password links', () => {
    expect(readEmailLink('?token_hash=abc&type=email')).toEqual({ kind: 'token', token: 'abc', type: 'email' })
    expect(readEmailLink('?token_hash=abc&type=recovery')).toEqual({ kind: 'token', token: 'abc', type: 'recovery' })
  })
  it('ignores other token types', () => {
    expect(readEmailLink('?token_hash=abc&type=email_change')).toBeNull()
    expect(readEmailLink('?token_hash=abc')).toBeNull()
  })
  it('recognises default links and failures', () => {
    expect(readEmailLink('?code=123')).toEqual({ kind: 'code' })
    expect(readEmailLink('?error=access_denied&error_code=otp_expired')).toEqual({ kind: 'failed' })
    expect(readEmailLink('', '#error=access_denied&error_code=otp_expired')).toEqual({ kind: 'failed' })
  })
  it('leaves ordinary addresses alone', () => {
    expect(readEmailLink('?mode=signup', '#stats')).toBeNull()
    expect(readEmailLink('')).toBeNull()
  })
})
