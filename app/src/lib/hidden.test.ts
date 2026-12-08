import { describe, expect, it } from 'vitest'
import {
  concealHidden,
  cutRange,
  dropPart,
  hasHidden,
  hiddenKeys,
  hiddenSegments,
  hideRange,
  marker,
  nextPart,
  revealHidden,
  selectionSpan,
  toQuiet,
  toStored,
  unhidePart,
} from './hidden'

const text = `I was at the beach. ${marker(1)} Then I flew. ${marker(2)}`

describe('hidden text', () => {
  it('lists parts in order, once', () => {
    expect(hiddenKeys(`${marker(3)} a ${marker(1)} ${marker(3)}`)).toEqual([3, 1])
  })

  it('leaves hidden parts out without a trace', () => {
    expect(concealHidden(text)).toBe('I was at the beach. Then I flew.')
    expect(concealHidden(`I was at the beach ${marker(1)}.`)).toBe('I was at the beach.')
    expect(concealHidden(`At the beach, ${marker(1)}, and then home.`)).toBe('At the beach, and then home.')
    expect(concealHidden(`${marker(1)} Then I woke.`)).toBe('Then I woke.')
    expect(concealHidden(`One.\n\n${marker(1)}\n\nTwo.`)).toBe('One.\n\nTwo.')
    expect(concealHidden(`A ${marker(1)} ${marker(2)} B`)).toBe('A B')
    expect(concealHidden(`She said (${marker(1)} quietly) no.`)).toBe('She said (quietly) no.')
    expect(concealHidden('No hidden text here.')).toBe('No hidden text here.')
  })

  it('puts parts back, and leaves a missing one out', () => {
    expect(revealHidden(text, { 1: 'With Ana.', 2: 'Secret.' })).toBe('I was at the beach. With Ana. Then I flew. Secret.')
    expect(revealHidden(text, { 1: 'With Ana.' })).toBe('I was at the beach. With Ana. Then I flew.')
  })

  it('switches between the stored and the invisible spelling', () => {
    const quiet = toQuiet(text)
    expect(quiet).not.toContain('⟦')
    expect(quiet).toBe(`I was at the beach. \u{E0100} Then I flew. \u{E0101}`)
    expect(hasHidden(quiet)).toBe(true)
    expect(hiddenKeys(quiet)).toEqual([1, 2])
    expect(toStored(quiet)).toBe(text)
    expect(concealHidden(quiet)).toBe('I was at the beach. Then I flew.')
  })

  it('splits into runs and markers', () => {
    expect(hiddenSegments(`a ${marker(1)}b`)).toEqual([{ text: 'a ' }, { part: 1 }, { text: 'b' }])
  })

  it('picks a free part number', () => {
    expect(nextPart(text)).toBe(3)
    expect(nextPart('plain', { 4: 'x' })).toBe(5)
  })

  it('trims the selection, leaves edge markers in place, refuses to cut one', () => {
    expect(selectionSpan('  hello world  ', 0, 15)).toMatchObject({ ok: true, start: 2, end: 13, text: 'hello world', parts: [] })
    const at = text.indexOf('⟦')
    expect(selectionSpan(text, at + 2, text.length)).toEqual({ ok: false, reason: 'cuts-marker' })
    expect(selectionSpan(text, 0, at + marker(1).length)).toMatchObject({ ok: true, text: 'I was at the beach.', parts: [] })
    expect(selectionSpan(text, 0, text.indexOf('flew') + 5)).toMatchObject({ ok: true, parts: [1] })
    const quiet = toQuiet(text)
    expect(selectionSpan(quiet, quiet.indexOf('Then'), quiet.length)).toMatchObject({ ok: true, text: 'Then I flew.' })
    expect(selectionSpan(text, 3, 3)).toEqual({ ok: false, reason: 'empty' })
  })

  it('hides a range flush, taking the joining space, and puts it back', () => {
    const at = (src: string, part: string, quiet = false) => hideRange(src, src.indexOf(part), src.indexOf(part) + part.length, 1, quiet)
    const src = 'I saw Ana at the party.'
    const h = at(src, 'Ana')
    expect(h.text).toBe(`I saw${marker(1)} at the party.`)
    expect(h.body).toBe(' Ana')
    expect(unhidePart(h.text, 1, h.body)).toBe(src)
    expect(dropPart(h.text, 1)).toBe('I saw at the party.')
    expect(concealHidden(h.text)).toBe('I saw at the party.')
    // In the editor nothing is left to see: no gap, no stray space
    const q = at(src, 'Ana', true)
    expect(q.text.replace(/[\u{E0100}-\u{E01EF}]/gu, '')).toBe('I saw at the party.')
    expect(unhidePart(q.text, 1, q.body)).toBe(src)

    const s2 = 'At the beach with Ana, and then home.'
    expect(at(s2, 'with Ana').text).toBe(`At the beach${marker(1)}, and then home.`)
    const s3 = 'Secret first. Then the rest.'
    expect(at(s3, 'Secret first.')).toMatchObject({ text: `${marker(1)}Then the rest.`, body: 'Secret first. ' })
    const s4 = 'One.\n\nA secret paragraph.\n\nTwo.'
    expect(at(s4, 'A secret paragraph.').text).toBe(`One.${marker(1)}\n\nTwo.`)
    const s5 = 'One.\n\nSecret start. Rest of it.'
    expect(at(s5, 'Secret start.').text).toBe(`One.\n\n${marker(1)}Rest of it.`)
    for (const [s, p] of [[s2, 'with Ana'], [s3, 'Secret first.'], [s4, 'A secret paragraph.'], [s5, 'Secret start.']]) {
      const r = at(s, p)
      expect(unhidePart(r.text, 1, r.body)).toBe(s)
    }
  })

  it('cuts a range and closes the gap', () => {
    expect(cutRange('One two three four', 4, 13)).toEqual({ rest: 'One four', piece: 'two three' })
    expect(cutRange('First dream.\n\nSecond dream.\n\nThird.', 14, 27)).toEqual({ rest: 'First dream.\n\nThird.', piece: 'Second dream.' })
    expect(cutRange('Keep this. Move this', 11, 20)).toEqual({ rest: 'Keep this.', piece: 'Move this' })
    expect(cutRange('Move this\nKeep', 0, 9)).toEqual({ rest: 'Keep', piece: 'Move this' })
  })
})
