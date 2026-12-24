import { describe, expect, it } from 'vitest'
import { nearMissesIn, nearMissSpans, strongest } from './nearMiss'
import { marker } from './hidden'

const quote = (t: string) => nearMissSpans(t).map((s) => t.slice(s.start, s.end))

describe('missed moments', () => {
  it('points at whole sentences exactly, repeated ones included', () => {
    const t = 'We sat down.  It was weird!  Then lunch. It was weird!\nI flew home'
    expect(quote(t)).toEqual(['It was weird!', 'It was weird!', 'I flew home'])
    expect(nearMissSpans(t).map((s) => s.start)).toEqual([14, 41, 55])
  })

  it('reads the apostrophes phones type, and Spanish', () => {
    expect(quote('I thought this can’t be real. Fin.')).toEqual(['I thought this can’t be real.'])
    expect(nearMissSpans('Pensé que era un sueño.')[0].kind).toBe('questioned')
  })

  it('puts the strongest first and keeps reading order among equals', () => {
    const t = 'Something odd there. I was flying. Was I? Another weird thing. Am I dreaming now?'
    expect(strongest(nearMissSpans(t), 3).map((s) => t.slice(s.start, s.end))).toEqual(['Am I dreaming now?', 'I was flying.', 'Something odd there.'])
    expect(nearMissesIn(t, 1)[0]).toEqual({ kind: 'questioned', label: 'You nearly caught it', text: 'Am I dreaming now?' })
  })

  it('never quotes a hidden part', () => {
    expect(nearMissesIn(`We sat down. ${marker(1)} It was weird.`).map((m) => m.text)).toEqual(['It was weird.'])
  })
})
