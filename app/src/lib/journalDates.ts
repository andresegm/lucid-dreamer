/** Dates as people write them at the top of a journal entry. */

/** How to read 03/04/2021: month first (March 4) or day first (3 April). */
export type DateOrder = 'mdy' | 'dmy'

const LANGS = ['en', 'es', 'pt', 'fr', 'de', 'it']

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\./g, '')

function names(count: number, date: (i: number) => Date, field: 'month' | 'weekday'): Map<string, number> {
  const out = new Map<string, number>()
  for (const lang of LANGS) {
    for (const style of ['long', 'short'] as const) {
      const f = new Intl.DateTimeFormat(lang, { [field]: style, timeZone: 'UTC' })
      for (let i = 0; i < count; i++) {
        const name = plain(f.format(date(i)))
        if (!out.has(name)) out.set(name, i + 1)
      }
    }
  }
  return out
}

const MONTHS = names(12, (i) => new Date(Date.UTC(2023, i, 15)), 'month')
MONTHS.set('sept', 9)
const WEEKDAYS = names(7, (i) => new Date(Date.UTC(2023, 0, 1 + i)), 'weekday')
for (const [i, d] of ['sun', 'mon', 'tues', 'wed', 'thurs', 'fri', 'sat'].entries()) WEEKDAYS.set(d, i + 1)

function iso(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > new Date().getFullYear() + 1 || m < 1 || m > 12 || d < 1) return null
  if (d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function fullYear(s: string): number {
  if (s.length === 4) return Number(s)
  const y = 2000 + Number(s)
  return y > new Date().getFullYear() + 1 ? y - 100 : y
}

const ISO = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/
const NUMERIC = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/
const MONTH_FIRST = /^(\p{L}+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/u
const DAY_FIRST = /^(\d{1,2})(?:st|nd|rd|th|er|º|\.)?[\s-]+(?:(?:de|of)\s+)?(\p{L}+)\.?,?[\s-]+(?:(?:de|del)\s+)?(\d{4})(?!\d)/u

/** A date at the very start of `s`, and how many characters it takes up. */
export function dateAtStart(s: string, order: DateOrder): { iso: string; length: number } | null {
  let m = ISO.exec(s)
  if (m) return hit(iso(+m[1], +m[2], +m[3]), m)
  m = NUMERIC.exec(s)
  if (m) {
    const [a, b, y] = [+m[1], +m[3], fullYear(m[4])]
    // Dots are day first everywhere they are used, Lucid's own .txt export included
    const dayFirst = m[2] === '.' || order === 'dmy'
    return hit(dayFirst ? iso(y, b, a) ?? iso(y, a, b) : iso(y, a, b) ?? iso(y, b, a), m)
  }
  m = MONTH_FIRST.exec(s)
  if (m) return hit(iso(+m[3], MONTHS.get(plain(m[1])) ?? 0, +m[2]), m)
  m = DAY_FIRST.exec(s)
  if (m) return hit(iso(+m[3], MONTHS.get(plain(m[2])) ?? 0, +m[1]), m)
  return null
}

function hit(date: string | null, m: RegExpExecArray) {
  return date ? { iso: date, length: m[0].length } : null
}

const LEAD = /^[\s#>*_•[(–—-]*(?:(?:date|fecha|data|datum)\s*:\s*)?/i
const TIME = /^[\s,]*(?:at\s+|a las\s+|T)?\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s*[ap]\.?m\b\.?)?/i

/** Skips list marks, "Date:" and a weekday, so the date itself comes first. */
export function skipToDate(line: string): string {
  const s = line.replace(LEAD, '')
  const day = /^(\p{L}+(?:-feira)?)[.,]?\s+/u.exec(s)
  return day && WEEKDAYS.has(plain(day[1])) ? s.slice(day[0].length) : s
}

/** A line that opens an entry: its date, and whatever else is on the line (often the title). */
export function dateHeading(line: string, order: DateOrder): { iso: string; rest: string } | null {
  const s = skipToDate(line)
  const found = dateAtStart(s, order)
  if (!found) return null
  const rest = s.slice(found.length).replace(TIME, '')
  // "2023-03-04x" or "3/4/2023rd" is not a date heading
  if (/^[\p{L}\d]/u.test(rest)) return null
  return { iso: found.iso, rest: rest.replace(/^[\s\])*_:|,.–—-]+/, '').replace(/[\s*_]+$/, '') }
}

/**
 * Which order the numeric dates are in, judged from all of them: one 25/12 settles it for the file.
 * `ambiguous` when nothing settles it and the choice would change a date.
 */
export function judgeOrder(dates: string[], fallback: DateOrder): { order: DateOrder; ambiguous: boolean } {
  let dmy = 0, mdy = 0, open = 0
  for (const raw of dates) {
    const m = NUMERIC.exec(skipToDate(raw))
    if (!m || m[2] === '.') continue
    const a = +m[1], b = +m[3]
    if (a > 12 && b <= 12) dmy++
    else if (b > 12 && a <= 12) mdy++
    else if (a !== b && a <= 12 && b <= 12) open++
  }
  if (dmy && !mdy) return { order: 'dmy', ambiguous: false }
  if (mdy && !dmy) return { order: 'mdy', ambiguous: false }
  return { order: fallback, ambiguous: open > 0 }
}

/** The order this person most likely uses. */
export function localeOrder(): DateOrder {
  try {
    const parts = new Intl.DateTimeFormat(navigator.language).formatToParts(new Date(2023, 0, 20)).map((p) => p.type)
    return parts.indexOf('month') < parts.indexOf('day') ? 'mdy' : 'dmy'
  } catch {
    return 'mdy'
  }
}
