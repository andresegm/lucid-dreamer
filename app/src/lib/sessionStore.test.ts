import { describe, expect, it } from 'vitest'
import { sessionStore } from './sessionStore'

const KEY = 'sb-x-auth-token'
function disk() {
  const m = new Map<string, string>()
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

describe('the saved sign-in', () => {
  it('comes back when the browser drops it', () => {
    const d = disk(), s = sessionStore(() => d)
    s.setItem(KEY, 'a')
    d.m.clear()
    expect(s.getItem(KEY)).toBe('a')
    expect(d.m.get(KEY)).toBe('a')
  })

  it('stays gone after signing out, in every open tab', () => {
    const d = disk(), one = sessionStore(() => d), two = sessionStore(() => d)
    one.setItem(KEY, 'a')
    expect(two.getItem(KEY)).toBe('a')
    one.removeItem(KEY)
    expect(one.getItem(KEY)).toBeNull()
    expect(two.getItem(KEY)).toBeNull()
    two.setItem(KEY, 'b')
    expect(one.getItem(KEY)).toBe('b')
    d.m.clear()
    expect(one.getItem(KEY)).toBe('b')
  })

  it('works for the open page when nothing can be saved', () => {
    const s = sessionStore(() => { throw new Error('blocked') })
    s.setItem(KEY, 'a')
    expect(s.getItem(KEY)).toBe('a')
    s.removeItem(KEY)
    expect(s.getItem(KEY)).toBeNull()
  })
})
