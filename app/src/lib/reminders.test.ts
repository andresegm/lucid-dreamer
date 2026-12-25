import { describe, expect, it } from 'vitest'
import { remindersIcs } from './reminders'

const at = { wakeTime: '06:40', bedTime: '22:30' }
const events = (ics: string) => [...ics.matchAll(/^UID:(.+)@/gm)].map((m) => m[1])

describe('remindersIcs', () => {
  it('adds the morning and night reminders', () => {
    expect(events(remindersIcs(at, 'https://x.test'))).toEqual(['lucid-morning', 'lucid-night'])
  })
  it('can add only the morning one, daily at the wake-up time', () => {
    const ics = remindersIcs({ ...at, morningOnly: true }, 'https://x.test', new Date(2026, 11, 25, 20))
    expect(events(ics)).toEqual(['lucid-morning'])
    expect(ics).toContain('DTSTART:20261225T064000\r\n')
    expect(ics).toContain('RRULE:FREQ=DAILY')
    expect(ics).toContain('URL:https://x.test/capture')
  })
})
