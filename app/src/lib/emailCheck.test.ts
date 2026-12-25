import { describe, expect, it } from 'vitest'
import { emailProblem } from './emailCheck'

describe('emailProblem', () => {
  it('accepts real addresses', () => {
    for (const e of ['a@b.co', ' first.last+dreams@gmail.com ', 'x99@mail2.example.co.uk', 'me@123.com', 'o’neil@example.ie', 'josé@example.es', 'a@example.xn--p1ai', 'a@пример.рф', 'a@example.photography']) {
      expect(emailProblem(e), e).toBeNull()
    }
  })
  it('points at digits stuck on the end', () => {
    expect(emailProblem('first.second@gmail.com1234')).toBe('Check the end of your email: it says “.com1234”.')
  })
  it('catches unfinished addresses', () => {
    for (const e of ['', 'me', 'me@', '@gmail.com', 'me@gmail', 'me@gmail.', 'me@gmail..com', 'me@@gmail.com', 'm e@gmail.com', 'me.@gmail.com', 'a..b@gmail.com']) {
      expect(emailProblem(e), e).not.toBeNull()
    }
  })
})
