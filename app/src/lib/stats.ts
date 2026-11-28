import { addDays, differenceInCalendarDays, format, parseISO, startOfMonth, startOfWeek, startOfYear, subDays } from 'date-fns'
import { localISO, parseLocalISO } from './format'
import type { DreamLite, Lucidity } from './types'

export type Range = 'all' | '1y' | '6m' | '3m' | '30d' | '7d'
export type Granularity = 'week' | 'month' | 'year'

export function rangeStart(r: Range, now = new Date()): Date | null {
  switch (r) {
    case '7d': return subDays(now, 7)
    case '30d': return subDays(now, 30)
    case '3m': return subDays(now, 91)
    case '6m': return subDays(now, 182)
    case '1y': return subDays(now, 365)
    default: return null
  }
}

export interface StatsInput {
  dreams: DreamLite[]
  range: Range
  /** Notes count as remembered mornings for streaks. */
  includeNotes: boolean
}

export interface Streaks {
  current: number
  longest: number
  lastEntry: string | null
  /** Inclusive start of the longest consecutive run (most recent if tied). */
  longestStart: string | null
  /** Inclusive end of the longest consecutive run. */
  longestEnd: string | null
}

/** One bucket per calendar day: how many entries, and how many were lucid or semi-lucid. */
export function recallByDate(dreams: DreamLite[]): Map<string, { count: number; lucid: number }> {
  const map = new Map<string, { count: number; lucid: number }>()
  for (const d of dreams) {
    const cur = map.get(d.date) ?? { count: 0, lucid: 0 }
    cur.count++
    if (d.entry_type === 'dream' && d.lucidity !== 'non-lucid') cur.lucid++
    map.set(d.date, cur)
  }
  return map
}

/** Heat level 0–3 used by the home sparkline and the stats calendar. */
export function heatLevel(count: number): number {
  if (count <= 0) return 0
  return count >= 3 ? 3 : count
}

function localCalendarDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function computeStreaks(dates: string[], today = new Date()): Streaks {
  const empty: Streaks = { current: 0, longest: 0, lastEntry: null, longestStart: null, longestEnd: null }
  const days = Array.from(new Set(dates)).sort()
  if (!days.length) return empty

  let longest = 1
  let run = 1
  let runStart = 0
  let longestStart = days[0]
  let longestEnd = days[0]

  for (let i = 1; i < days.length; i++) {
    const gap = differenceInCalendarDays(parseLocalISO(days[i]), parseLocalISO(days[i - 1]))
    if (gap === 1) {
      run++
    } else {
      run = 1
      runStart = i
    }
    // Prefer the most recent run when lengths tie (e.g. current streak matches a past best).
    if (run >= longest) {
      longest = run
      longestStart = days[runStart]
      longestEnd = days[i]
    }
  }

  const last = parseLocalISO(days[days.length - 1])
  const sinceLast = differenceInCalendarDays(localCalendarDay(today), last)
  let current = 0
  if (sinceLast <= 1) {
    current = 1
    for (let i = days.length - 1; i > 0; i--) {
      if (differenceInCalendarDays(parseLocalISO(days[i]), parseLocalISO(days[i - 1])) === 1) current++
      else break
    }
  }
  return { current, longest, lastEntry: days[days.length - 1], longestStart, longestEnd }
}

/** Lucid or semi-lucid; semi-lucid counts as lucid across Stats, Practice and Sleep. */
export const isLucid = (d: Pick<DreamLite, 'lucidity'>) => d.lucidity !== 'non-lucid'

export function computeStats({ dreams, range, includeNotes }: StatsInput) {
  const start = rangeStart(range)
  const inRange = dreams.filter((d) => (includeNotes || d.entry_type === 'dream') && (!start || parseISO(d.date) >= start))
  const onlyDreams = inRange.filter((d) => d.entry_type === 'dream')

  const byLucidity: Record<Lucidity, number> = { 'non-lucid': 0, 'semi-lucid': 0, lucid: 0 }
  for (const d of onlyDreams) byLucidity[d.lucidity]++
  const lucidCount = byLucidity.lucid + byLucidity['semi-lucid']

  const induction = new Map<string, number>()
  for (const d of onlyDreams) if (isLucid(d)) induction.set(d.induction_method ?? 'Unspecified', (induction.get(d.induction_method ?? 'Unspecified') ?? 0) + 1)

  // span → choose granularity
  const first = onlyDreams.length ? parseISO(onlyDreams[0].date) : null
  const last = onlyDreams.length ? parseISO(onlyDreams[onlyDreams.length - 1].date) : null
  const spanDays = first && last ? differenceInCalendarDays(last, first) : 0
  // Short ranges get weeks: a month bucket would draw a 7-day range as one bar
  const autoGranularity: Granularity = range === '7d' || range === '30d' || range === '3m' ? 'week' : spanDays > 365 * 3 ? 'year' : 'month'

  const weekday = Array.from({ length: 7 }, (_, i) => ({ label: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i], total: 0, lucid: 0 }))
  for (const d of onlyDreams) {
    const w = parseISO(d.date).getDay()
    weekday[w].total++
    if (isLucid(d)) weekday[w].lucid++
  }

  const streaks = computeStreaks(inRange.map((d) => d.date))
  const mornings = new Set(inRange.map((d) => d.date)).size

  return { inRange, onlyDreams, byLucidity, lucidCount, induction, autoGranularity, weekday, streaks, mornings }
}

/** Most used tags in `dreams`, leaving out names in `skip` (lowercase). */
export function topTags(dreams: DreamLite[], skip: Set<string>, limit = 10) {
  const counts = new Map<string, { id: string; name: string; n: number }>()
  for (const d of dreams) for (const t of d.tags) {
    if (skip.has(t.name.toLowerCase())) continue
    const e = counts.get(t.id) ?? { id: t.id, name: t.name, n: 0 }
    e.n++
    counts.set(t.id, e)
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).slice(0, limit)
}

/** Share of the last `days` mornings (today included) with an entry. */
export function recallRate(dates: Iterable<string>, days: number, today: string): { mornings: number; days: number } {
  const from = localISO(subDays(parseLocalISO(today), days - 1))
  const set = new Set<string>()
  for (const d of dates) if (d >= from && d <= today) set.add(d)
  return { mornings: set.size, days }
}

/** The most recent lucid or semi-lucid dream's date. */
export function lastLucidDate(dreams: DreamLite[]): string | null {
  let last: string | null = null
  for (const d of dreams) if (d.entry_type === 'dream' && isLucid(d) && (!last || d.date > last)) last = d.date
  return last
}

export interface TagPair {
  a: { id: string; name: string }
  b: { id: string; name: string }
  together: number
  lift: number
}

/**
 * Pairs that show up together more often than chance. Lift 2 = twice the independent rate.
 * Ranked by lift weighted by how many dreams share the pair, so two rare tags that met
 * three times don't outrank a pair that runs through dozens of dreams.
 */
export function tagPairs(shown: DreamLite[], minTogether = 3, limit = 12, skip: Set<string> = new Set()): TagPair[] {
  const n = shown.length
  if (n < 8) return []
  const counts = new Map<string, { id: string; name: string; n: number }>()
  const together = new Map<string, number>()

  for (const d of shown) {
    const seen = new Set<string>()
    const tags = d.tags.filter((t) => {
      if (seen.has(t.id) || skip.has(t.name.toLowerCase())) return false
      seen.add(t.id)
      return true
    })
    for (const t of tags) {
      const e = counts.get(t.id) ?? { id: t.id, name: t.name, n: 0 }
      e.n++
      counts.set(t.id, e)
    }
    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) {
        const [x, y] = tags[i].id < tags[j].id ? [tags[i], tags[j]] : [tags[j], tags[i]]
        const key = `${x.id}|${y.id}`
        together.set(key, (together.get(key) ?? 0) + 1)
      }
    }
  }

  const out: TagPair[] = []
  for (const [key, both] of together) {
    if (both < minTogether) continue
    const [idA, idB] = key.split('|')
    const a = counts.get(idA)
    const b = counts.get(idB)
    if (!a || !b) continue
    const lift = (both * n) / (a.n * b.n)
    if (lift < 1.25) continue
    out.push({ a: { id: a.id, name: a.name }, b: { id: b.id, name: b.name }, together: both, lift })
  }
  const score = (p: TagPair) => p.together * Math.log2(p.lift)
  return out.sort((x, y) => score(y) - score(x) || y.together - x.together).slice(0, limit)
}

export function trendSeries(shown: DreamLite[], granularity: Granularity, range: Range) {
  // Build continuous buckets from start → now so gaps show as zeros
  const start = rangeStart(range) ?? (shown.length ? parseISO(shown[0].date) : new Date())
  const buckets = new Map<string, { label: string; lucid: number; semi: number; non: number }>()
  const now = new Date()
  const weekOf = (d: Date) => startOfWeek(d, { weekStartsOn: 1 })
  const cursor = granularity === 'year' ? startOfYear(start) : granularity === 'week' ? weekOf(start) : startOfMonth(start)
  const key = (d: Date) => (granularity === 'year' ? format(d, 'yyyy') : granularity === 'week' ? format(weekOf(d), 'yyyy-MM-dd') : format(d, 'yyyy-MM'))
  // "Nov ’26", not "Nov 26", which reads as a date
  const label = (d: Date) => (granularity === 'year' ? format(d, 'yyyy') : granularity === 'week' ? format(d, 'MMM d') : format(d, "MMM ''yy"))
  let c = new Date(cursor)
  let guard = 0
  // ~900 weeks since 2009; the guard only stops a runaway loop
  while (c <= now && guard++ < 1500) {
    buckets.set(key(c), { label: label(c), lucid: 0, semi: 0, non: 0 })
    if (granularity === 'year') c.setFullYear(c.getFullYear() + 1)
    else if (granularity === 'week') c = addDays(c, 7)
    else c.setMonth(c.getMonth() + 1)
  }
  for (const d of shown) {
    const k = key(parseISO(d.date))
    const b = buckets.get(k)
    if (!b) continue
    if (d.lucidity === 'lucid') b.lucid++
    else if (d.lucidity === 'semi-lucid') b.semi++
    else b.non++
  }
  // Lucid share per bucket. Null below a handful of dreams (one lucid dream alone would read as 100%),
  // so the line breaks there instead of swinging.
  return Array.from(buckets.values()).map((b) => {
    const total = b.lucid + b.semi + b.non
    return { ...b, rate: total >= MIN_FOR_RATE ? Math.round(((b.lucid + b.semi) / total) * 100) : null }
  })
}

/** Dreams a period needs before its lucid share is plotted. */
export const MIN_FOR_RATE = 5
