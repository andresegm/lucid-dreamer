import { describe, expect, it } from 'vitest'
import {
  concealHidden,
  cutRange,
  hiddenKeys,
  hiddenSegments,
  hideRange,
  marker,
  nextPart,
  revealHidden,
  selectionSpan,
  unhidePart,
} from './hidden'

const text = `I was at the beach. ${marker(1)} Then I flew. ${marker(2)}`

describe('hidden text', () => {
  it('lists parts in order, once', () => {
    expect(hiddenKeys(`${marker(3)} a ${marker(1)} ${marker(3)}`)).toEqual([3, 1])
  })

  it('conceals and reveals', () => {
    expect(concealHidden(text)).toBe('I was at the beach. [hidden] Then I flew. [hidden]')
    expect(revealHidden(text, { 1: 'With Ana.', 2: 'Secret.' })).toBe('I was at the beach. With Ana. Then I flew. Secret.')
    expect(revealHidden(text, { 1: 'With Ana.' })).toBe('I was at the beach. With Ana. Then I flew. [hidden]')
  })

  it('splits into runs and markers', () => {
    expect(hiddenSegments(`a ${marker(1)}b`)).toEqual([{ text: 'a ' }, { part: 1 }, { text: 'b' }])
  })

  it('picks a free part number', () => {
    expect(nextPart(text)).toBe(3)
    expect(nextPart('plain', { 4: 'x' })).toBe(5)
  })

  it('trims the selection and refuses to cut a marker', () => {
    const s = selectionSpan('  hello world  ', 0, 15)
    expect(s).toMatchObject({ ok: true, start: 2, end: 13, text: 'hello world', parts: [] })
    const at = text.indexOf('⟦')
    expect(selectionSpan(text, at + 2, text.length)).toEqual({ ok: false, reason: 'cuts-marker' })
    expect(selectionSpan(text, 0, at + marker(1).length)).toMatchObject({ ok: true, parts: [1] })
    expect(selectionSpan(text, 3, 3)).toEqual({ ok: false, reason: 'empty' })
  })

  it('hides a range and puts it back', () => {
    const src = 'I saw Ana at the party.'
    const h = hideRange(src, 6, 9, 1)
    expect(h.text).toBe(`I saw ${marker(1)} at the party.`)
    expect(h.body).toBe('Ana')
    expect(unhidePart(h.text, 1, h.body)).toBe(src)
  })

  it('cuts a range and closes the gap', () => {
    expect(cutRange('One two three four', 4, 13)).toEqual({ rest: 'One four', piece: 'two three' })
    expect(cutRange('First dream.\n\nSecond dream.\n\nThird.', 14, 27)).toEqual({ rest: 'First dream.\n\nThird.', piece: 'Second dream.' })
    expect(cutRange('Keep this. Move this', 11, 20)).toEqual({ rest: 'Keep this.', piece: 'Move this' })
    expect(cutRange('Move this\nKeep', 0, 9)).toEqual({ rest: 'Keep', piece: 'Move this' })
  })
})
