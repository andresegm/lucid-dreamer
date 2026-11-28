import { describe, expect, it, vi } from 'vitest'
import { attemptStats, sessionDate, suggestWbtb, upcomingEvening, weekNights, type PracticeDay } from './practice'
import { timeInBed } from './sleep'

// These helpers are pure; the module just happens to import the client, which needs a WebSocket Node 20 lacks
vi.mock('./supabase', () => ({
  configError: null,
  supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } },
}))

const day = (date: string, mild = true): PracticeDay => ({ date, rc_count: 0, mild_at: mild ? `${date}T04:30:00Z` : null, mild_cue: '', mild_dream_id: null })

describe('night boundaries', () => {
  it('files a session before noon under this morning, after noon under tomorrow', () => {
    expect(sessionDate(new Date(2026, 10, 28, 4, 30))).toBe('2026-11-28')
    expect(sessionDate(new Date(2026, 10, 28, 22, 0))).toBe('2026-11-29')
  })

  it('treats the hours before 4 a.m. as last night', () => {
    expect(upcomingEvening(new Date(2026, 10, 28, 2, 0))).toBe('2026-11-27')
    expect(upcomingEvening(new Date(2026, 10, 28, 20, 0))).toBe('2026-11-28')
  })
})

describe('weekNights', () => {
  // Wednesday evening; Monday is planned
  const now = new Date(2026, 10, 25, 20, 0)

  it('marks a planned night done when the next morning has a session', () => {
    const monday = weekNights([day('2026-11-24')], [1], now)[0]
    expect(monday).toMatchObject({ evening: '2026-11-23', planned: true, state: 'done' })
  })

  it('marks a past planned night without a session as missed, and tonight as tonight', () => {
    const week = weekNights([], [1, 3], now)
    expect(week[0].state).toBe('missed')
    expect(week[2]).toMatchObject({ evening: '2026-11-25', state: 'tonight' })
  })
})

describe('suggestWbtb', () => {
  it('wakes after six hours when the night is long enough', () => {
    const s = suggestWbtb([], '00:00', '08:00')
    expect(s).toMatchObject({ alarm: '06:15', sleepMin: 360, leftMin: 105, fromLogs: 0, alarmDayOffset: 1 })
  })

  it('falls back to four and a half hours on a short night', () => {
    expect(suggestWbtb([], '01:00', '07:00')).toMatchObject({ alarm: '05:45', sleepMin: 270 })
  })
})

describe('attemptStats', () => {
  it('counts every session night, remembered or not, against nights without one', () => {
    const dreams = [
      { date: '2026-11-20', entry_type: 'dream', lucidity: 'lucid' },
      { date: '2026-11-21', entry_type: 'dream', lucidity: 'non-lucid' },
      { date: '2026-11-21', entry_type: 'note', lucidity: 'non-lucid' },
    ]
    expect(attemptStats([day('2026-11-20'), day('2026-11-22')], dreams, '2026-11-28')).toEqual({
      attempts: 2, attemptRecall: 1, attemptLucid: 1, otherNights: 1, otherLucid: 0,
    })
  })
})

describe('timeInBed', () => {
  it('crosses midnight', () => {
    expect(timeInBed('23:30', '07:00')).toBe(450)
    expect(timeInBed(null, '07:00')).toBeNull()
  })
})
