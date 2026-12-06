import { describe, expect, it } from 'vitest'
import { bedDay, checkDay, morningAfter, trackedTimesFor, wakeAt } from './sleepTracker'

describe('bedDay', () => {
  it('keeps the evening before 6 a.m.', () => {
    expect(bedDay(new Date(2026, 11, 6, 0, 40))).toBe('2026-12-05')
    expect(bedDay(new Date(2026, 11, 6, 5, 59))).toBe('2026-12-05')
  })
  it('is today from 6 a.m. on', () => {
    expect(bedDay(new Date(2026, 11, 5, 22, 30))).toBe('2026-12-05')
    expect(bedDay(new Date(2026, 11, 6, 6, 0))).toBe('2026-12-06')
  })
})

describe('morningAfter', () => {
  it('crosses months and years', () => {
    expect(morningAfter('2026-12-31')).toBe('2027-01-01')
  })
})

describe('wakeAt', () => {
  it('lands on the morning after the bed day', () => {
    const t = { start: new Date(2026, 11, 5, 23, 40).toISOString(), day: '2026-12-05' }
    expect(wakeAt(t, '07:10')).toEqual(new Date(2026, 11, 6, 7, 10))
  })
  it('moves a day on when the time would be before going to bed', () => {
    const t = { start: new Date(2026, 11, 6, 2, 0).toISOString(), day: '2026-12-05' }
    expect(wakeAt(t, '01:30')).toEqual(new Date(2026, 11, 7, 1, 30))
  })
})

describe('trackedTimesFor', () => {
  const last = { start: new Date(2026, 11, 5, 23, 40).toISOString(), end: new Date(2026, 11, 6, 7, 10).toISOString(), date: '2026-12-06' }
  it('gives clock times for that morning only', () => {
    expect(trackedTimesFor(last, '2026-12-06')).toEqual({ bed: '23:40', wake: '07:10', minutes: 450 })
    expect(trackedTimesFor(last, '2026-12-05')).toBeNull()
    expect(trackedTimesFor(null, '2026-12-06')).toBeNull()
  })
})

describe('checkDay', () => {
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m)
  it('holds the evening past midnight until 6 a.m.', () => {
    expect(checkDay(null, null, at(6, 0, 35))).toBe('2026-12-05')
    expect(checkDay(null, null, at(6, 5, 59))).toBe('2026-12-05')
    expect(checkDay(null, null, at(6, 6, 0))).toBe('2026-12-06')
    expect(checkDay(null, null, at(5, 23, 0))).toBe('2026-12-05')
  })
  it('stays on a tracked night’s evening until I’m up', () => {
    const tracking = { start: at(6, 0, 40).toISOString(), day: '2026-12-05' }
    expect(checkDay(tracking, null, at(6, 9, 0))).toBe('2026-12-05')
  })
  it('moves on once a tracked night ended this morning, even before 6 a.m.', () => {
    const last = { start: at(5, 23, 0).toISOString(), end: at(6, 5, 0).toISOString(), date: '2026-12-06' }
    expect(checkDay(null, last, at(6, 5, 10))).toBe('2026-12-06')
  })
  it('ignores an evening nap that ended before midnight', () => {
    const last = { start: at(5, 20, 0).toISOString(), end: at(5, 21, 0).toISOString(), date: '2026-12-06' }
    expect(checkDay(null, last, at(6, 0, 30))).toBe('2026-12-05')
  })
})
