import { describe, expect, it } from 'vitest'
import { authMessage } from './authMessage'

describe('authMessage', () => {
  it('never shows the empty reason of a server fault', () => {
    expect(authMessage({ message: '{}', status: 500 }, true)).toMatch(/Check the address for typos/)
    expect(authMessage({ message: '{}', status: 503 })).toMatch(/on our side/)
  })
  it('says when there is no connection', () => {
    expect(authMessage({ message: 'Failed to fetch', status: 0 }, true)).toMatch(/Check your connection/)
  })
  it('keeps the everyday answers', () => {
    expect(authMessage({ message: 'Invalid login credentials', status: 400 })).toBe('Wrong email or password.')
    expect(authMessage({ message: 'email rate limit exceeded', status: 429 }, true)).toMatch(/Too many tries/)
  })
})
