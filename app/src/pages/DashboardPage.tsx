import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { eachDayOfInterval, endOfWeek, format, parseISO, startOfDay, startOfWeek, subDays, subWeeks } from 'date-fns'
import { BookOpen, Dices, Flame, GraduationCap, ListChecks, ListFilter, MoonStar, Plus, Sparkles, Tags } from 'lucide-react'
import clsx from 'clsx'
import { fetchAllLite, fetchDreams, fetchRandomDream, fetchTags } from '@/lib/api'
import { toggleListFavorite } from '@/lib/favorite'
import { computeStreaks, heatLevel, recallByDate } from '@/lib/stats'
import { useSettings } from '@/lib/settings'
import { addDays, nightsDone, weekNights } from '@/lib/practice'
import { usePractice } from '@/lib/usePractice'
import { pickMorningLine } from '@/lib/recallTips'
import { EMPTY_FILTERS, type Dream, type DreamLite, type Tag } from '@/lib/types'
import { fmtDate } from '@/lib/format'
import { useCheckDay } from '@/lib/sleepTracker'
import { onDreamsChanged, showToast } from '@/lib/toast'
import { DreamNightList } from '@/components/DreamCard'
import { DailyChecklist, MissedCue } from '@/components/DailyChecklist'
import { EarlySteps, Welcome } from '@/components/GettingStarted'
import { ErrorBox, Kpi, Skeleton } from '@/components/ui'
import { RandomTags, randomTagLabel } from '@/components/RandomTags'

function greeting(now = new Date()) {
  const h = now.getHours()
  if (h < 5) return 'Still night'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export function DashboardPage() {
  const navigate = useNavigate()
  const { settings, update } = useSettings()
  const [lite, setLite] = useState<DreamLite[] | null>(null)
  const [recent, setRecent] = useState<Dream[]>([])
  const [error, setError] = useState<unknown>(null)
  const [randomBusy, setRandomBusy] = useState(false)
  const [randomTagsOpen, setRandomTagsOpen] = useState(false)
  const [tags, setTags] = useState<Tag[] | null>(null)
  const [changes, setChanges] = useState(0)
  const [showList, setShowList] = useState(false)
  useEffect(() => onDreamsChanged(() => setChanges((n) => n + 1)), [])

  // The evening a tracked night started on, until the user is up
  const today = useCheckDay()
  const since = useMemo(() => addDays(today, -14), [today])
  const { uid, days } = usePractice(since)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetchAllLite(),
      fetchDreams({ ...EMPTY_FILTERS, includeNotes: settings.showNotesInList, sort: 'newest' }, 1, 4),
    ])
      .then(([all, page]) => {
        if (cancelled) return
        setError(null)
        setLite(all)
        setRecent(page.rows)
      })
      .catch((e) => { if (!cancelled) setError(e) })
    return () => { cancelled = true }
  }, [settings.showNotesInList, changes])

  // Tags are only needed once Random dream is narrowed to some, or its tag picker is open
  const needTags = randomTagsOpen || settings.randomTags.length > 0
  useEffect(() => {
    if (!needTags || tags) return
    let cancelled = false
    fetchTags().then((rows) => { if (!cancelled) setTags(rows) }).catch(() => {})
    return () => { cancelled = true }
  }, [needTags, tags])

  // Forget tags that were deleted, merged or locked since they were picked
  const randomTagList = useMemo(() => (tags ?? []).filter((t) => settings.randomTags.includes(t.id)), [tags, settings.randomTags])
  useEffect(() => {
    if (tags && randomTagList.length !== settings.randomTags.length) update({ randomTags: randomTagList.map((t) => t.id) })
  }, [tags, randomTagList, settings.randomTags.length, update])
  const randomLabel = randomTagLabel(randomTagList.map((t) => t.name), settings.randomTagMode)

  const todayCount = useMemo(() => (lite ? lite.filter((d) => d.date === today).length : 0), [lite, today])

  const recallLine = useMemo(() => {
    if (!lite) return null
    const dreams = lite.filter((d) => d.entry_type === 'dream')
    const recentDreams = dreams.slice(-30)
    return pickMorningLine({
      todayCount,
      lastDate: dreams.length ? dreams[dreams.length - 1].date : null,
      recentCount: recentDreams.length,
      recentLucid: recentDreams.filter((d) => d.lucidity !== 'non-lucid').length,
    })
  }, [lite, todayCount])

  const plan = settings.practiceNights
  const practiceDone = useMemo(() => nightsDone(weekNights(days, plan, new Date(), 0, today)), [days, plan, today])

  const kpis = useMemo(() => {
    if (!lite) return null
    const dreams = lite.filter((d) => d.entry_type === 'dream')
    const weekStart = startOfDay(subDays(new Date(), 6))
    const thisWeek = new Set(dreams.filter((d) => parseISO(d.date) >= weekStart).map((d) => d.date)).size
    // Recent rather than all-time, so the number moves when practice does
    const monthStart = startOfDay(subDays(new Date(), 29))
    const lastMonth = dreams.filter((d) => parseISO(d.date) >= monthStart)
    const lucid30 = lastMonth.filter((d) => d.lucidity !== 'non-lucid').length
    const streaks = computeStreaks(lite.filter((d) => settings.showNotesInList || d.entry_type === 'dream').map((d) => d.date))
    return { total: dreams.length, thisWeek, lucid30, month: lastMonth.length, streak: streaks.current }
  }, [lite, settings.showNotesInList])

  function toggleFav(d: Dream) {
    void toggleListFavorite(d, setRecent)
  }

  async function openRandomDream() {
    if (randomBusy) return
    setRandomBusy(true)
    try {
      const filter = settings.randomTags.length ? { tags: settings.randomTags, mode: settings.randomTagMode } : undefined
      const dream = await fetchRandomDream(undefined, filter)
      if (!dream) {
        if (filter) showToast(randomLabel ? `No dreams tagged ${randomLabel}.` : 'No dreams have those tags.')
        return
      }
      navigate(`/dream/${dream.id}`, { state: { fromRandom: true, randomTagged: Boolean(filter), randomLabel } })
    } catch (e) {
      setError(e)
    } finally {
      setRandomBusy(false)
    }
  }

  if (error) return <ErrorBox error={error} />
  if (!lite || !kpis)
    return (
      <div>
        <Skeleton className="h-8 w-48 mb-6" />
        <Skeleton className="h-72 w-full mb-4" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-[var(--gap)]">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
      </div>
    )

  // Nothing saved yet: a place to start. The checklist stays for someone who already practices here.
  if (lite.length === 0) {
    const list = showList || days.length > 0
    return (
      <div className="fade-in">
        <div className="mb-5">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Welcome to Lucid</h1>
          <p className="text-sm text-muted mt-1">Pick one to start. The rest can wait.</p>
        </div>
        <Welcome />
        {list ? (
          <DailyChecklist uid={uid} days={days} todayCount={todayCount} recallLine={recallLine} />
        ) : (
          <button type="button" className="btn btn-ghost -ml-2" onClick={() => setShowList(true)}>
            <ListChecks size={16} /> Show the daily checklist
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted mb-1">{fmtDate(today, 'EEEE, MMM d')}</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{greeting()}</h1>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/capture')}>
          <Plus size={16} /> Write now
        </button>
      </div>

      <DailyChecklist uid={uid} days={days} todayCount={todayCount} recallLine={recallLine} />

      <EarlySteps dreams={kpis.total} />

      <MissedCue recent={recent} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-[var(--gap)] mb-5">
        <Kpi icon={<Flame size={16} />} label="Streak" value={`${kpis.streak}d`} sub={kpis.streak ? 'keep the mornings going' : 'write tomorrow to start'} accent="#fb7185" />
        <Kpi icon={<BookOpen size={16} />} label="Nights this week" value={String(kpis.thisWeek)} sub={`${kpis.total.toLocaleString()} ${kpis.total === 1 ? 'dream' : 'dreams'} in all`} />
        <Kpi
          icon={<Sparkles size={16} />}
          label="Lucid, 30 days"
          value={String(kpis.lucid30)}
          sub={kpis.month ? `of ${kpis.month} ${kpis.month === 1 ? 'dream' : 'dreams'}` : 'no dreams yet'}
          accent="var(--lucid)"
        />
        <Kpi
          icon={<MoonStar size={16} />}
          label="WBTB this week"
          value={plan.length ? `${practiceDone}/${plan.length}` : String(practiceDone)}
          sub={plan.length ? 'planned nights done' : 'no nights planned'}
        />
      </div>

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4 mb-5">
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Recent</h2>
            <Link to="/dreams" className="text-sm text-muted hover:text-fg">All dreams</Link>
          </div>
          {recent.length === 0 ? (
            <div className="card text-center py-10">
              <p className="font-medium">Nothing written yet</p>
              <p className="text-sm text-muted mt-1 mb-4">A single image is enough for the first entry.</p>
              <button className="btn btn-primary" onClick={() => navigate('/capture')}><Plus size={16} /> Write now</button>
            </div>
          ) : (
            <DreamNightList dreams={recent} showPreview={settings.showPreview} onToggleFavorite={toggleFav} />
          )}
        </section>

        <div className="grid gap-4 content-start">
          <section className="card">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold">Last 12 weeks</h2>
              <Link to="/stats#recall" className="text-xs text-muted hover:text-fg">Full calendar</Link>
            </div>
            <SparkRecall dreams={lite} onSelect={(iso) => navigate(`/dreams?from=${iso}&to=${iso}`)} />
          </section>

          <section className="card">
            <h2 className="font-semibold mb-3">Jump</h2>
            <div className="grid grid-cols-2 gap-2">
              <Link to="/new" className="btn justify-start"><Plus size={16} /> New dream</Link>
              <button
                type="button"
                className="btn justify-start"
                disabled={randomBusy || kpis.total === 0}
                onClick={() => void openRandomDream()}
              >
                <Dices size={16} /> {randomBusy ? 'Picking…' : 'Random dream'}
              </button>
              <Link to="/practice" className="btn justify-start"><MoonStar size={16} /> Practice</Link>
              <Link to="/tags" className="btn justify-start"><Tags size={16} /> Tags</Link>
              <Link to="/stats#lucid" className="btn justify-start"><Sparkles size={16} /> Lucid</Link>
              <Link to="/learn" className="btn justify-start"><GraduationCap size={16} /> Learn</Link>
            </div>
            {kpis.total > 0 && (
              <p className="text-xs text-muted mt-3 break-words">
                {randomLabel ? (
                  <>Random dream picks from dreams tagged <span className="text-fg font-medium">{randomLabel}</span>. </>
                ) : null}
                <button
                  type="button"
                  className="inline-flex items-center gap-1 hover:text-fg underline decoration-[var(--border-strong)] underline-offset-2"
                  onClick={() => setRandomTagsOpen((o) => !o)}
                  aria-expanded={randomTagsOpen}
                >
                  {!randomTagsOpen && !randomLabel && <ListFilter size={12} aria-hidden />}
                  {randomTagsOpen ? 'Done' : randomLabel ? 'Change' : 'Limit Random dream to tags'}
                </button>
              </p>
            )}
            {randomTagsOpen && (tags ? (
              <RandomTags tags={tags} selected={settings.randomTags} mode={settings.randomTagMode} onChange={update} />
            ) : (
              <Skeleton className="h-24 mt-3" />
            ))}
          </section>
        </div>
      </div>
    </div>
  )
}

function SparkRecall({ dreams, onSelect }: { dreams: DreamLite[]; onSelect: (iso: string) => void }) {
  const { days, byDate } = useMemo(() => {
    const end = endOfWeek(new Date(), { weekStartsOn: 1 })
    const start = startOfWeek(subWeeks(end, 11), { weekStartsOn: 1 })
    return { days: eachDayOfInterval({ start, end }), byDate: recallByDate(dreams) }
  }, [dreams])

  const weeks: Date[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))

  return (
    <div>
      <div className="cal-year flex gap-[3px]">
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-rows-7 gap-[3px] flex-1 min-w-0">
            {week.map((d) => {
              const iso = format(d, 'yyyy-MM-dd')
              const info = byDate.get(iso)
              const level = heatLevel(info?.count ?? 0)
              return (
                <button
                  key={iso}
                  type="button"
                  title={info ? `${fmtDate(iso, 'MMM d')} · ${info.count}` : fmtDate(iso, 'MMM d')}
                  className={clsx('cal-cell w-full')}
                  data-level={level}
                  data-lucid={info?.lucid ? 'true' : undefined}
                  disabled={!info}
                  onClick={() => info && onSelect(iso)}
                />
              )
            })}
          </div>
        ))}
      </div>
      <p className="text-[11px] text-faint mt-3">Gold marks a lucid or semi-lucid morning.</p>
    </div>
  )
}
