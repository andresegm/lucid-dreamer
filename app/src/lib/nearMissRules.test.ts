import { describe, expect, it } from 'vitest'
import { nearMissSpans, strongest } from './nearMiss'
import { RULES } from './nearMissRules'

const kindOf = (t: string) => nearMissSpans(t)[0]?.kind ?? null

describe('what counts as a moment', () => {
  it.each([
    ['I thought it had all been a dream.', 'questioned'],
    ['This feels like a dream.', 'questioned'],
    ['I wake up, in my dorm.', 'false-awakening'],
    ['I thought I had actually awakened.', 'false-awakening'],
    ['Then I had a FA.', 'false-awakening'],
    ['My dead grandmother waved at me.', 'gone'],
    ['My father had died but he was cooking.', 'gone'],
    ['My grandparents were both alive.', 'gone'],
    ['The dog became a man.', 'changed'],
    ['She took my sister’s form.', 'changed'],
    ['I flew over the city.', 'impossible'],
    ['I walked through the wall.', 'impossible'],
    ['The door opened by itself.', 'impossible'],
    ['My teeth fell out.', 'body'],
    ['I couldn’t scream.', 'body'],
    ['The light switch did nothing.', 'broken'],
    ['I could not read the clock.', 'broken'],
    ['A zombie was at the door.', 'creature'],
    ['There was a shark in the pool.', 'animal'],
    ['The kitchen was a little different.', 'place'],
    ['I was in my old house again.', 'place'],
    ['Dream skips, we are at the beach.', 'scene'],
    ['I found myself in a palace.', 'scene'],
    ['It didn’t make any sense.', 'odd'],
    ['They were chasing us.', 'danger'],
    ['It was like a video game.', 'fiction'],
    ['I wondered why she was there.', 'wondered'],
    ['Volé sobre el mar.', 'impossible'],
    ['Las cosas eran raras.', 'odd'],
    ['Se me cayeron los dientes.', 'body'],
    ['Mi abuela estaba viva.', 'gone'],
    ['La luz no prendía.', 'broken'],
    ['De repente estaba en la playa.', 'scene'],
  ])('%s is %s', (text, kind) => expect(kindOf(text)).toBe(kind))

  it.each([
    'We flew to Madrid by plane.',
    'There was a fly in my soup.',
    'My phone was dead again.',
    'It was impossible to park.',
    'I woke up and wrote this down.',
    'A log was floating down the river.',
    'We watched a zombie movie.',
    'It is a dream journal with a blue cover.',
    'The path turned into a narrow road.',
    'She changed into dry clothes.',
    'The ending of the film was different.',
    'It made sense to go home.',
    'Te extraño mucho, le dije.',
    'We had lunch and talked about work.',
  ])('leaves "%s" alone', (text) => expect(kindOf(text)).toBeNull())

  it('counts zombies once per dream, and vague signs last', () => {
    const t = 'I was chased by a zombie. They were shooting at us. A zombie came in. Another zombie fell. The lamp was so weird.'
    expect(strongest(nearMissSpans(t), 5).map((s) => s.kind)).toEqual(['creature', 'odd', 'danger'])
  })

  it('has no lookbehind, which older iPhones refuse to load', () => {
    for (const r of RULES) expect(r.pattern.source + (r.unless?.source ?? '')).not.toMatch(/\(\?<[=!]/)
  })
})
