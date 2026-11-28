import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeStreaks, lastLucidDate, MIN_FOR_RATE, recallRate, tagPairs, trendSeries } from './stats'
import type { DreamLite, Lucidity } from './types'

let n = 0
function dream(date: string, lucidity: Lucidity = 'non-lucid', tags: string[] = [], entry_type: 'dream' | 'note' = 'dream'): DreamLite {
  return { id: `d${n++}`, date, lucidity, induction_method: null, entry_type, favorite: false, tags: tags.map((t) => ({ id: t, name: t })) }
}

describe('computeStreaks', () => {
  const dates = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-25', '2026-11-26', '2026-11-26']

  it('counts the run ending yesterday as current, and finds the longest run', () => {
    const s = computeStreaks(dates, new Date(2026, 10, 27, 9))
    expect(s.current).toBe(2)
    expect(s.longest).toBe(3)
    expect([s.longestStart, s.longestEnd]).toEqual(['2026-11-20', '2026-11-22'])
    expect(s.lastEntry).toBe('2026-11-26')
  })

  it('drops the current streak after a missed morning', () => {
    expect(computeStreaks(dates, new Date(2026, 10, 28, 9)).current).toBe(0)
  })

  it('handles an empty journal', () => {
    expect(computeStreaks([], new Date()).longest).toBe(0)
  })
})

describe('recallRate', () => {
  it('counts distinct mornings in the window, today included', () => {
    expect(recallRate(['2026-11-28', '2026-11-27', '2026-11-27', '2026-11-22', '2026-11-21'], 7, '2026-11-28')).toEqual({ mornings: 3, days: 7 })
  })
})

describe('lastLucidDate', () => {
  it('ignores notes and non-lucid dreams, and counts semi-lucid', () => {
    const list = [dream('2026-09-22', 'lucid'), dream('2026-10-01', 'semi-lucid'), dream('2026-11-01'), dream('2026-11-02', 'lucid', [], 'note')]
    expect(lastLucidDate(list)).toBe('2026-10-01')
  })
})

describe('trendSeries', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 28, 12))
  })
  afterEach(() => vi.useRealTimers())

  it('gives a lucid share only to periods with enough dreams', () => {
    const list = [
      dream('2026-10-05', 'lucid'), dream('2026-10-06'),
      dream('2026-11-01', 'lucid'), dream('2026-11-02', 'lucid'), dream('2026-11-03', 'semi-lucid'), dream('2026-11-04', 'lucid'), dream('2026-11-05'),
    ]
    const series = trendSeries(list, 'month', 'all')
    expect(series.map((b) => b.label)).toEqual(["Oct '26", "Nov '26"])
    expect(series[0].rate).toBeNull()
    expect(series[1]).toMatchObject({ lucid: 3, semi: 1, non: 1, rate: 80 })
    expect(MIN_FOR_RATE).toBe(5)
  })

  it('splits a 30-day range into Monday-starting weeks', () => {
    const series = trendSeries([dream('2026-11-24')], 'week', '30d')
    expect(series.map((b) => b.label)).toEqual(['Oct 26', 'Nov 2', 'Nov 9', 'Nov 16', 'Nov 23'])
    expect(series[4].non).toBe(1)
  })
})

describe('tagPairs', () => {
  const list = [
    ...Array.from({ length: 12 }, (_, i) => dream(`2026-01-${String(i + 1).padStart(2, '0')}`, 'non-lucid', ['A', 'B', 'WILD'])),
    ...Array.from({ length: 3 }, (_, i) => dream(`2026-02-0${i + 1}`, 'non-lucid', ['X', 'Y'])),
    ...Array.from({ length: 5 }, (_, i) => dream(`2026-03-0${i + 1}`, 'non-lucid', ['Z', 'WILD'])),
  ]

  it('ranks a pair running through many dreams above a rare pair with a higher multiplier', () => {
    const pairs = tagPairs(list, 3, 12, new Set(['wild']))
    expect(pairs.map((p) => `${p.a.name}+${p.b.name}`)).toEqual(['A+B', 'X+Y'])
    expect(pairs[1].lift).toBeGreaterThan(pairs[0].lift)
  })

  it('leaves out skipped tags', () => {
    const pairs = tagPairs(list, 3, 12, new Set(['wild']))
    expect(pairs.some((p) => p.a.name === 'WILD' || p.b.name === 'WILD')).toBe(false)
  })
})
