import { useState, type PointerEvent } from 'react'
import { addDays, format, startOfWeek } from 'date-fns'
import type { DreamLite, Lucidity } from '@/lib/types'
import { computeStats, heatLevel, recallByDate, tagPairs, trendSeries } from '@/lib/stats'
import { localISO } from '@/lib/format'

const WEEKS = 52

/** Always the same numbers, so the example doesn't change on every visit. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Place or person, what tends to come with it, how common the scene is (running total), how often the two meet. */
const SCENES: [string, string, number, number][] = [
  ['old school', 'exam', 0.3, 0.7], ['grandfather', 'kitchen', 0.41, 0.8], ['light switch', 'hallway', 0.53, 0.6],
  ['sea', 'flying', 0.74, 0.4], ['train', 'late', 0.86, 0.5], ['house', 'stairs', 1, 0.3],
]
const METHODS: [string, number][] = [['MILD', 0.48], ['DILD', 0.8], ['WILD', 0.93], ['DEILD', 1]]

/** A made-up year of dreams ending today. The figures drawn from it come from the same code as the Stats page. */
function exampleYear(today: Date) {
  const rand = seeded(11)
  const start = addDays(startOfWeek(today, { weekStartsOn: 1 }), -7 * (WEEKS - 1))
  const days: string[] = []
  const dreams: DreamLite[] = []
  for (let i = 0; i < WEEKS * 7; i++) {
    const day = addDays(start, i)
    // Drawn for every day, future ones included, so the pattern doesn't shift with the weekday
    const [remembers, count, ...rest] = Array.from({ length: 2 + 3 * 5 }, rand)
    if (day > today) break
    const date = localISO(day)
    days.push(date)
    const along = i / (WEEKS * 7)
    if (remembers > 0.42 + along * 0.2) continue
    for (let n = 0; n < (count > 0.93 ? 3 : count > 0.72 ? 2 : 1); n++) {
      const [lucid, method, scene, both, other] = rest.slice(n * 5, n * 5 + 5)
      const lucidity: Lucidity = lucid < 0.04 + along * 0.13 ? 'lucid' : 'non-lucid'
      const at = SCENES.findIndex(([, , upTo]) => scene <= upTo)
      const names = [SCENES[at][0], both < SCENES[at][3] ? SCENES[at][1] : SCENES[(at + 1 + Math.floor(other * 5)) % SCENES.length][1]]
      dreams.push({
        id: `${i}-${n}`, date, lucidity, entry_type: 'dream', favorite: false,
        induction_method: lucidity === 'lucid' ? METHODS.find(([, upTo]) => method <= upTo)![0] : null,
        tags: names.map((name) => ({ id: name, name })),
      })
    }
  }
  const { induction, lucidCount, mornings } = computeStats({ dreams, range: 'all', includeNotes: true })
  return {
    days, dreams, mornings, lucidCount,
    byDate: recallByDate(dreams),
    months: trendSeries(dreams, 'month', 'all').slice(-12),
    methods: [...induction].sort((a, b) => b[1] - a[1]),
    pairs: tagPairs(dreams, 3, 4),
  }
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** The Stats page in one panel: a year of mornings, then how often, how, and what goes together. */
export function StatsDemo() {
  const [year] = useState(() => exampleYear(new Date()))
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  const { days, byDate, months, methods, pairs } = year
  const topRate = Math.max(1, ...months.map((m) => m.rate ?? 0))
  const topMethod = Math.max(1, ...methods.map(([, n]) => n))

  function point(e: PointerEvent) {
    const el = (e.target as Element).closest('[data-tip]')
    if (!el) { setTip(null); return }
    const r = el.getBoundingClientRect()
    setTip({ text: el.getAttribute('data-tip')!, x: r.left + r.width / 2, y: r.top })
  }

  return (
    <figure onPointerMove={point} onPointerDown={point} onPointerLeave={() => setTip(null)}>
      <div className="card" style={{ padding: 'clamp(1.1rem, 3vw, 2rem)' }}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="font-medium">Mornings you remembered</h3>
          <p className="text-sm text-muted tabular-nums">{plural(year.dreams.length, 'dream')} in a year, {year.lucidCount} lucid</p>
        </div>
        <div
          className="cal-year flex gap-[3px] mt-4"
          role="img"
          aria-label={`Calendar of ${year.mornings} mornings in a year with a dream written down, and which of them had a lucid dream.`}
        >
          {Array.from({ length: WEEKS }, (_, w) => (
            // A phone has room for half a year at a size you can still read
            <div key={w} className={`grid-rows-7 gap-[3px] flex-1 min-w-0 ${w < WEEKS / 2 ? 'hidden sm:grid' : 'grid'}`}>
              {Array.from({ length: 7 }, (_, d) => {
                const date = days[w * 7 + d]
                const info = date ? byDate.get(date) : undefined
                return (
                  <span
                    key={d}
                    className="cal-cell"
                    data-empty={date ? undefined : 'true'}
                    data-level={heatLevel(info?.count ?? 0)}
                    data-lucid={info?.lucid ? 'true' : undefined}
                    data-tip={date && `${format(new Date(`${date}T12:00`), 'EEE, MMM d')}: ${info ? plural(info.count, 'dream') + (info.lucid ? `, ${info.lucid} lucid` : '') : 'nothing written'}`}
                  />
                )
              })}
            </div>
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 mt-4 text-xs text-muted">
          <li className="flex items-center gap-1.5"><span className="cal-cell" data-level="1" /><span className="cal-cell" data-level="3" /> Dreams written, few to many</li>
          <li className="flex items-center gap-1.5"><span className="cal-cell" data-level="3" data-lucid="true" /> Lucid that night</li>
        </ul>

        <div className="grid md:grid-cols-3 gap-8 mt-7 pt-7 border-t" style={{ borderColor: 'var(--border)' }}>
          <section className="flex flex-col">
            <h3 className="font-medium">How often you notice</h3>
            <p className="text-sm text-muted mt-0.5">Share of dreams that were lucid, by month</p>
            <div
              className="flex items-end gap-1 h-40 mt-auto pt-5"
              role="img"
              aria-label={months.map((m) => `${m.label}: ${m.rate == null ? 'too few dreams' : `${m.rate}%`}`).join(', ')}
            >
              {months.map((m) => (
                <div key={m.label} className="flex-1 h-full flex items-end" data-tip={`${m.label}: ${m.rate == null ? 'too few dreams to say' : `${m.rate}% lucid`}`}>
                  <div className="w-full rounded-t" style={{ height: `${((m.rate ?? 0) / topRate) * 100}%`, minHeight: 2, background: m.rate ? 'var(--lucid)' : 'var(--border-strong)' }} />
                </div>
              ))}
            </div>
            <div className="flex justify-between text-xs text-muted mt-2 tabular-nums" aria-hidden>
              <span>{months[0]?.label}</span><span>highest {topRate}%</span><span>{months[months.length - 1]?.label}</span>
            </div>
          </section>

          <section>
            <h3 className="font-medium">What got you there</h3>
            <p className="text-sm text-muted mt-0.5">Lucid dreams by technique</p>
            <ul className="grid gap-3 mt-5">
              {methods.map(([name, n]) => (
                <li key={name} className="text-sm" data-tip={`${name}: ${plural(n, 'lucid dream')}`}>
                  <div className="flex justify-between mb-1"><span>{name}</span><span className="text-muted tabular-nums">{n}</span></div>
                  <div className="h-2 rounded-r" style={{ width: `${(n / topMethod) * 100}%`, background: 'var(--accent)' }} />
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="font-medium">What shows up together</h3>
            <p className="text-sm text-muted mt-0.5">Compared with chance</p>
            <ul className="grid gap-3 mt-5">
              {pairs.map((p) => (
                <li key={p.a.id + p.b.id} className="flex items-center gap-1.5 text-sm min-w-0" data-tip={`Together in ${plural(p.together, 'dream')}`}>
                  <span className="chip min-w-0 truncate">{p.a.name}</span>
                  <span className="text-muted" aria-hidden>+</span>
                  <span className="chip min-w-0 truncate">{p.b.name}</span>
                  <span className="ml-auto font-medium tabular-nums">{p.lift.toFixed(1)}×</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <figcaption className="text-xs text-muted mt-3">Example data. Yours fills in as you write, or all at once when you import an old journal.</figcaption>
      {tip && (
        <div className="cal-tip" role="presentation" style={{ left: Math.min(Math.max(tip.x, 90), window.innerWidth - 90), top: tip.y - 8, transform: 'translate(-50%, -100%)' }}>{tip.text}</div>
      )}
    </figure>
  )
}
