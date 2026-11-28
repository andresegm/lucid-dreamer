import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { differenceInCalendarDays } from 'date-fns'
import { ChevronRight, Flame, Moon, Sparkles, TrendingUp, Hourglass } from 'lucide-react'
import { fetchAllLite } from '@/lib/api'
import { EMOTIONS, EMOTION_NAMES } from '@/lib/emotions'
import type { DreamLite } from '@/lib/types'
import { computeStats, isLucid, lastLucidDate, MIN_FOR_RATE, recallRate, tagPairs, topTags, trendSeries, type Granularity, type Range, type TagPair } from '@/lib/stats'
import { TECHNIQUE_TAGS } from '@/lib/signs'
import { useSettings, type PatternsScope, type StatsPanel } from '@/lib/settings'
import { fmtDate, fmtDateRange, parseLocalISO, todayISO } from '@/lib/format'
import { EmotionRadar, HBarList, Legend, Ring, StackedBars, TrendChart, type Slice } from '@/components/charts'
import { RecallCalendar } from '@/components/RecallCalendar'
import { RecallTipsCard } from '@/components/RecallTips'
import { DreamSigns } from '@/components/DreamSigns'
import { ErrorBox, Kpi, PageHeader, Segmented, Skeleton, Switch } from '@/components/ui'

const COLORS = { lucid: 'var(--lucid)', semi: 'var(--semi)', non: 'var(--nonlucid)', rate: 'var(--text)' }
const METHOD_PALETTE = ['var(--accent)', 'var(--lucid)', 'var(--semi)', '#34d399', '#fb7185', '#e879f9', '#94a3b8', '#f97316']
const RANGE_LABEL: Record<Exclude<Range, 'all'>, string> = { '7d': 'Last 7 days', '30d': 'Last 30 days', '3m': 'Last 3 months', '6m': 'Last 6 months', '1y': 'Last 12 months' }
/** Emotions have their own chart, and technique tags (WILD, reality check…) describe how, not what. */
const NOT_CONTENT = new Set([...EMOTION_NAMES, ...TECHNIQUE_TAGS])

function panelFromHash(hash: string): StatsPanel | null {
  if (hash === '#recall' || hash === '#recall-tips') return 'recall'
  if (hash === '#lucid') return 'lucid'
  if (hash === '#patterns') return 'patterns'
  return null
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

export function StatsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { statsPrefs: prefs, updateStats } = useSettings()
  const [data, setData] = useState<DreamLite[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => { fetchAllLite().then(setData).catch(setError) }, [])

  // The link decides the tab on first paint, so /stats#patterns never flashes the last-used tab
  const panel = panelFromHash(location.hash) ?? prefs.panel
  useEffect(() => {
    if (panel !== prefs.panel) updateStats({ panel })
  }, [panel, prefs.panel, updateStats])

  const stats = useMemo(() => (data ? computeStats({ dreams: data, range: prefs.range, includeNotes: prefs.includeNotes }) : null), [data, prefs.range, prefs.includeNotes])
  const granularity: Granularity = prefs.granularity === 'auto' ? stats?.autoGranularity ?? 'month' : prefs.granularity
  const trend = useMemo(() => (stats ? trendSeries(stats.onlyDreams, granularity, prefs.range) : []), [stats, granularity, prefs.range])

  if (error) return <ErrorBox error={error} />
  if (!stats || !data)
    return (
      <div>
        <PageHeader title="Stats" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-[var(--gap)]">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
      </div>
    )

  const { byLucidity, onlyDreams, lucidCount, induction, streaks, weekday } = stats
  const today = todayISO()
  const total = onlyDreams.length
  const lucidPct = total ? Math.round((lucidCount / total) * 100) : 0
  const dreamMornings = new Set(onlyDreams.map((d) => d.date)).size
  const firstDate = data.find((d) => d.entry_type === 'dream')?.date ?? null
  const lastLucid = lastLucidDate(data)
  const sinceLucid = lastLucid ? differenceInCalendarDays(parseLocalISO(today), parseLocalISO(lastLucid)) : null

  const setPanel = (next: StatsPanel) => {
    updateStats({ panel: next })
    navigate({ pathname: '/stats', hash: next }, { replace: true })
  }

  return (
    <div className="fade-in">
      <PageHeader
        title="Stats"
        subtitle={prefs.range === 'all' ? (firstDate ? `All time · since ${fmtDate(firstDate, 'MMM yyyy')}` : 'All time') : RANGE_LABEL[prefs.range]}
        actions={
          <Segmented<Range>
            value={prefs.range}
            onChange={(range) => updateStats({ range })}
            options={[{ value: '7d', label: '7d' }, { value: '30d', label: '30d' }, { value: '3m', label: '3m' }, { value: '6m', label: '6m' }, { value: '1y', label: '1y' }, { value: 'all', label: 'All' }]}
          />
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-[var(--gap)] mb-4">
        <Kpi icon={<Moon size={16} />} label="Dreams" value={total.toLocaleString()} sub={total ? `on ${plural(dreamMornings, 'morning')}` : 'none in this range'} />
        <Kpi
          icon={<Sparkles size={16} />}
          label="Lucid"
          value={lucidCount.toLocaleString()}
          sub={total ? `${lucidPct}% of dreams${byLucidity['semi-lucid'] ? ` · ${byLucidity['semi-lucid']} semi` : ''}` : '—'}
          accent="var(--lucid)"
        />
        <Kpi
          icon={<Hourglass size={16} />}
          label="Since last lucid"
          value={sinceLucid == null ? '—' : sinceLucid === 0 ? 'Today' : `${sinceLucid}d`}
          sub={lastLucid ? fmtDate(lastLucid, 'MMM d, yyyy') : 'none yet'}
          accent="var(--lucid)"
        />
        <Kpi
          icon={<Flame size={16} />}
          label="Streak"
          value={`${streaks.current}d`}
          sub={streaks.longest ? `best ${streaks.longest}d${streaks.longestStart && streaks.longestEnd ? ` · ${fmtDateRange(streaks.longestStart, streaks.longestEnd)}` : ''}` : 'write tomorrow to start'}
          accent="#fb7185"
        />
      </div>

      <div className="mb-4">
        <Segmented<StatsPanel>
          className="w-full max-w-md [&>button]:flex-1"
          value={panel}
          onChange={setPanel}
          options={[
            { value: 'recall', label: 'Recall' },
            { value: 'lucid', label: 'Lucid' },
            { value: 'patterns', label: 'Patterns' },
          ]}
        />
      </div>

      {panel === 'recall' && (
        <RecallPanel
          data={data}
          stats={stats}
          today={today}
          includeNotes={prefs.includeNotes}
          range={prefs.range}
          onIncludeNotes={(includeNotes) => updateStats({ includeNotes })}
          onSelectDay={(iso) => navigate(`/dreams?from=${iso}&to=${iso}`)}
          weekday={weekday}
        />
      )}

      {panel === 'lucid' && (
        <div className="grid gap-4 fade-in">
          <p className="text-sm text-muted -mt-1">
            How often you notice you’re dreaming, and what got you there. Semi-lucid counts as lucid.{' '}
            <Link to="/learn#methods" className="text-muted hover:text-fg underline underline-offset-2">What the labels mean</Link>
          </p>

          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3">
              <h2 className="font-semibold flex items-center gap-2"><TrendingUp size={16} className="text-accent" /> Lucid dreams over time</h2>
              <Segmented<Granularity | 'auto'>
                value={prefs.granularity}
                onChange={(g) => updateStats({ granularity: g })}
                options={[{ value: 'auto', label: 'Auto' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]}
              />
            </div>
            {total ? (
              <>
                <TrendChart data={trend} colors={COLORS} />
                <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-muted">
                  <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS.non }} /> Non-lucid</li>
                  <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS.semi }} /> Semi</li>
                  <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS.lucid }} /> Lucid</li>
                  <li className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full" style={{ background: COLORS.rate }} /> Lucid share (a {granularity} with {MIN_FOR_RATE}+ dreams)</li>
                </ul>
              </>
            ) : (
              <div className="text-sm text-faint py-10 text-center">No dreams in this range.</div>
            )}
          </div>

          <MethodsCard dreams={onlyDreams} induction={induction} lucidCount={lucidCount} />

          <DreamSigns />
        </div>
      )}

      {panel === 'patterns' && (
        <PatternsPanel
          dreams={onlyDreams}
          scope={prefs.patternsScope}
          onScope={(patternsScope) => updateStats({ patternsScope })}
        />
      )}
    </div>
  )
}

function RecallPanel({
  data, stats, today, includeNotes, range, onIncludeNotes, onSelectDay, weekday,
}: {
  data: DreamLite[]
  stats: ReturnType<typeof computeStats>
  today: string
  includeNotes: boolean
  range: Range
  onIncludeNotes: (v: boolean) => void
  onSelectDay: (iso: string) => void
  weekday: { label: string; total: number; lucid: number }[]
}) {
  const counted = useMemo(() => data.filter((d) => includeNotes || d.entry_type === 'dream'), [data, includeNotes])
  const rates = useMemo(() => [7, 30, 90].map((days) => ({ ...recallRate(counted.map((d) => d.date), days, today), label: `Last ${days} days` })), [counted, today])

  return (
    <div className="grid gap-4 fade-in">
      <p className="text-sm text-muted -mt-1">Mornings you remembered, and how to remember more.</p>

      <div className="card">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 mb-4">
          <div>
            <h2 className="font-semibold">Recall rate</h2>
            <p className="text-xs text-muted mt-0.5">Mornings with at least one entry. Recall comes before lucidity.</p>
          </div>
          <Switch checked={includeNotes} onChange={onIncludeNotes} label={<span className="text-xs text-muted">Notes count</span>} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          {rates.map((r) => {
            const pct = Math.round((r.mornings / r.days) * 100)
            return (
              <div key={r.days} className="min-w-0">
                <div className="text-xl font-semibold tabular-nums leading-none">{pct}%</div>
                <div className="text-xs text-muted mt-1.5 tabular-nums">{r.mornings} of {r.days}</div>
                <div className="h-1.5 rounded-full mt-2 overflow-hidden" style={{ background: 'var(--bg-elev-2)' }} aria-hidden>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--accent)' }} />
                </div>
                <div className="text-[11px] text-faint mt-1.5">{r.label}</div>
              </div>
            )
          })}
        </div>
      </div>

      <RecallCalendar dreams={counted} range={range} onSelectDay={onSelectDay} />

      <div className="card">
        <h2 className="font-semibold mb-1">By weekday</h2>
        <p className="text-xs text-muted mb-3">
          Dreams by the morning they were written{stats.onlyDreams.length ? '' : ' (none in this range)'}, and how many were lucid.
        </p>
        <StackedBars
          data={weekday.map((w) => ({ label: w.label, non: w.total - w.lucid, lucid: w.lucid }))}
          series={[{ key: 'non', color: COLORS.non, name: 'Non-lucid' }, { key: 'lucid', color: COLORS.lucid, name: 'Lucid' }]}
          height={200}
        />
      </div>

      <RecallTipsCard />
    </div>
  )
}

/** How lucid dreams started: the logged method, and in-dream events tagged on them. */
function MethodsCard({ dreams, induction, lucidCount }: { dreams: DreamLite[]; induction: Map<string, number>; lucidCount: number }) {
  const slices: Slice[] = [...induction.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, value], i) => ({ name, value, color: METHOD_PALETTE[i % METHOD_PALETTE.length] }))

  // Autotagged when the text mentions them. A reality check that didn't lead to lucidity is worth seeing too.
  const cues = ['reality check', 'false awakening'].map((name) => {
    const tagged = dreams.filter((d) => d.tags.some((t) => t.name.toLowerCase() === name))
    return { name, lucid: tagged.filter(isLucid).length, not: tagged.filter((d) => !isLucid(d)).length }
  }).filter((c) => c.lucid + c.not > 0)

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold">How you became lucid</h2>
        <span className="text-xs text-muted">{plural(lucidCount, 'lucid dream')}</span>
      </div>
      {slices.length ? (
        <div className="grid sm:grid-cols-[auto_minmax(0,26rem)] gap-5 sm:gap-8 items-center">
          <Ring data={slices} center={slices[0].name} sub="most common" size={180} />
          <Legend data={slices} />
        </div>
      ) : (
        <div className="text-sm text-faint py-8 text-center">No lucid dreams in this range.</div>
      )}
      {cues.length > 0 && (
        <div className="border-t mt-4 pt-3" style={{ borderColor: 'var(--border)' }}>
          <div className="text-xs text-muted mb-2">Tagged in the dream</div>
          <ul className="grid gap-1.5 text-sm max-w-md">
            {cues.map((c) => (
              <li key={c.name} className="flex items-baseline gap-2">
                <span className="flex-1 capitalize">{c.name}</span>
                <span className="tabular-nums text-muted">{c.lucid} lucid</span>
                <span className="tabular-nums text-faint w-24 text-right">{c.not} not lucid</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function PatternsPanel({ dreams, scope, onScope }: { dreams: DreamLite[]; scope: PatternsScope; onScope: (s: PatternsScope) => void }) {
  const navigate = useNavigate()
  const lucidDreams = useMemo(() => dreams.filter(isLucid), [dreams])
  const scoped = scope === 'lucid' ? lucidDreams : dreams

  const emotionCounts = EMOTIONS.map((e) => ({ ...e, n: scoped.filter((d) => d.tags.some((t) => t.name.toLowerCase() === e.name)).length }))
  const emotionHits = emotionCounts.filter((e) => e.n > 0)
  const emotionDreams = scoped.filter((d) => d.tags.some((t) => EMOTION_NAMES.has(t.name.toLowerCase()))).length
  const tags = useMemo(() => topTags(scoped, NOT_CONTENT), [scoped])
  const pairs = useMemo(() => tagPairs(scoped, scoped.length >= 80 ? 3 : 2, 12, TECHNIQUE_TAGS), [scoped])
  const openTag = (name: string) => {
    const id = scoped.flatMap((d) => d.tags).find((t) => t.name.toLowerCase() === name)?.id
    if (id) navigate(`/tag/${id}`)
  }
  const none = scope === 'lucid' ? 'No lucid dreams in this range.' : null

  return (
    <div className="grid gap-4 fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3 -mt-1">
        <p className="text-sm text-muted min-w-0 flex-1 basis-64">Feelings, recurring tags, and pairs that show up together more than chance.</p>
        <Segmented<PatternsScope>
          value={scope}
          onChange={onScope}
          options={[{ value: 'all', label: `All dreams · ${dreams.length}` }, { value: 'lucid', label: `Lucid · ${lucidDreams.length}` }]}
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-[var(--gap)]">
        <div className="card">
          <h2 className="font-semibold mb-1">How dreams felt</h2>
          <p className="text-xs text-muted mb-3">
            The shape stretches toward whatever you tagged most.
            {emotionDreams ? ` ${plural(emotionDreams, 'dream')} tagged.` : ''}
          </p>
          {emotionHits.length ? (
            <div>
              <EmotionRadar items={emotionCounts} onSelect={openTag} />
              <div className="flex flex-wrap gap-1.5 mt-3">
                {emotionHits.map((e) => (
                  <button key={e.name} type="button" className="chip chip-btn" onClick={() => openTag(e.name)}>
                    {e.label} <span className="tabular-nums text-faint">{e.n}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-sm text-faint py-10 text-center">
              {none ?? (
                <>
                  No feeling tags in this range yet.{' '}
                  <Link to="/settings#emotion-scan" className="text-fg underline underline-offset-2">Scan older dreams</Link>
                  {' '}or tap chips the next time you write.
                </>
              )}
            </div>
          )}
        </div>
        <div className="card">
          <h2 className="font-semibold mb-1">Top tags</h2>
          <p className="text-xs text-muted mb-3">People, places and themes. Feelings and techniques are left out.</p>
          {tags.length ? (
            <HBarList items={tags.map((t) => ({ label: t.name, value: t.n, onClick: () => navigate(`/tag/${t.id}`) }))} />
          ) : (
            <div className="text-sm text-faint py-10 text-center">{none ?? 'No tags yet. Add some when you record a dream.'}</div>
          )}
        </div>
      </div>

      <div className="card">
        <h2 className="font-semibold mb-1">What shows up together</h2>
        <p className="text-xs text-muted mb-4">
          Tag pairs that keep landing in the same dreams, strongest and most frequent first. 5× means five times more often than chance. Tap to browse them.
        </p>
        {pairs.length ? (
          <PairList pairs={pairs} onOpen={(a, b) => navigate(`/dreams?tags=${a},${b}&tm=all`)} />
        ) : (
          <div className="text-sm text-faint py-8 text-center">{none ?? 'Need more overlapping tags in this range.'}</div>
        )}
      </div>
    </div>
  )
}

function PairList({ pairs, onOpen }: { pairs: TagPair[]; onOpen: (aId: string, bId: string) => void }) {
  // The bar follows the same score as the order (how much stronger than chance × how many dreams)
  const score = (p: TagPair) => p.together * Math.log2(p.lift)
  const maxScore = Math.max(...pairs.map(score), 0.01)
  return (
    <ul className="-mx-1">
      {pairs.map((p, i) => {
        const pct = Math.max(8, Math.min(100, (score(p) / maxScore) * 100))
        return (
          <li key={`${p.a.id}-${p.b.id}`}>
            <button
              type="button"
              className="group w-full text-left rounded-xl px-2.5 py-2.5 transition-colors hover:bg-[var(--bg-elev-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              onClick={() => onOpen(p.a.id, p.b.id)}
            >
              <div className="flex items-start gap-2 sm:gap-2.5">
                <span className="text-[11px] tabular-nums text-faint w-4 shrink-0 pt-1.5 text-right">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="chip truncate min-w-0">{p.a.name}</span>
                    <span className="text-faint text-xs shrink-0" aria-hidden>+</span>
                    <span className="chip truncate min-w-0">{p.b.name}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2 min-w-0">
                    <div
                      className="min-w-0 flex-1 h-1.5 rounded-full overflow-hidden"
                      style={{ background: 'color-mix(in srgb, var(--text) 10%, transparent)' }}
                      aria-hidden
                    >
                      <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, background: 'var(--accent)', opacity: 0.45 + 0.55 * (pct / 100) }} />
                    </div>
                    <span className="text-[11px] text-muted tabular-nums shrink-0 whitespace-nowrap">{plural(p.together, 'dream')}</span>
                  </div>
                </div>
                <div className="shrink-0 text-right pt-0.5 w-12 text-sm font-semibold tabular-nums leading-none tracking-tight">
                  {p.lift >= 10 ? Math.round(p.lift) : p.lift.toFixed(1)}×
                </div>
                <ChevronRight size={14} className="text-faint shrink-0 mt-0.5 opacity-40 group-hover:opacity-100 transition-opacity" aria-hidden />
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
