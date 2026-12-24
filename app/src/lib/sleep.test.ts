import { describe, expect, it } from 'vitest'
import { emptySleepLog, estimateSleep, withTimes } from './sleep'

const night = { ...emptySleepLog('2026-12-24'), rem_min: 95 }

describe('sleep estimate', () => {
  it('is 10 minutes less than time in bed, across midnight', () => {
    expect(estimateSleep('23:00', '07:00')).toBe(470)
    expect(estimateSleep('00:30', '08:00')).toBe(440)
    expect(estimateSleep('23:00', null)).toBeNull()
    expect(estimateSleep('07:00', '07:05')).toBe(0)
  })

  it('appears once both times are in, then follows them', () => {
    const bed = withTimes(night, { bed_time: '23:00' })
    expect(bed.total_sleep_min).toBeNull()
    const both = withTimes(bed, { wake_time: '07:00' })
    expect(both.total_sleep_min).toBe(470)
    expect(withTimes(both, { wake_time: '08:00' }).total_sleep_min).toBe(530)
    expect(withTimes(both, { wake_time: null }).total_sleep_min).toBeNull()
  })

  it('leaves your own number, and an earlier REM value, alone', () => {
    const own = { ...withTimes(night, { bed_time: '23:00', wake_time: '07:00' }), total_sleep_min: 400 }
    const later = withTimes(own, { wake_time: '08:00' })
    expect(later.total_sleep_min).toBe(400)
    expect(later.rem_min).toBe(95)
  })
})
