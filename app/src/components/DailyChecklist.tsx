import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlarmClock, BedDouble, Check, MoonStar, Plus, Settings2, Undo2 } from 'lucide-react'
import clsx from 'clsx'
import { fetchTags } from '@/lib/api'
import { checklistDone, fetchSleepLogs, fmtMinutes, SLEEP_CHECKLIST, timeInBed, type SleepLog } from '@/lib/sleep'
import { SLEEP_LATENCY_MIN, addDays, addRealityCheck, nextPlannedEvening, suggestWbtb, upcomingEvening, type PracticeDay } from '@/lib/practice'
import { useSettings } from '@/lib/settings'
import { genericTrigger, signOfDay, signsFromTags, type DreamSign } from '@/lib/signs'
import { useScannedSigns } from '@/lib/useScannedSigns'
import { findNearMisses } from '@/lib/nearMiss'
import { fmtDate, parseLocalISO } from '@/lib/format'
import { NEW_DAY_HOUR, clockTime, trackedTimesFor, useCheckDay, useSleepTracker } from '@/lib/sleepTracker'
import type { Dream } from '@/lib/types'
import { Switch } from '@/components/ui'

export type ChecklistKey = 'dreams' | 'sleep' | 'wbtb' | 'rc' | 'intention' | 'alarm' | 'bed'

/** In the order of the day: morning, daytime, evening. */
const ITEMS: { key: ChecklistKey; label: string; hint: string }[] = [
  { key: 'dreams', label: 'Write down your dreams', hint: 'Every morning, even when nothing came back.' },
  { key: 'sleep', label: 'Log last night’s sleep', hint: 'Bed time, wake-up, how rested you feel.' },
  { key: 'wbtb', label: 'WBTB + MILD session', hint: 'Only shows the morning after a practice night.' },
  { key: 'rc', label: 'Reality checks', hint: 'Counted through the day toward your goal.' },
  { key: 'intention', label: 'Tonight’s intention', hint: 'One line to hold as you fall asleep.' },
  { key: 'alarm', label: 'Set the WBTB alarm', hint: 'Only shows on the evening of a practice night.' },
  { key: 'bed', label: 'Go to sleep', hint: 'Shows from 6 p.m. Tap it in bed: the list stays on this day until you’re up, and your sleep log gets the times.' },
]

interface Props {
  uid: string
  /** Practice days loaded on Home (reality checks and night sessions). */
  days: PracticeDay[]
  /** Dream and note entries dated today. */
  todayCount: number
  /** Shown under the dreams item while nothing is written yet. */
  recallLine: string | null
}

/**
 * Home's list of what's worth doing each day. Items tick themselves from what's already logged
 * (a dream for today, a sleep log, a night session, the reality-check count, a locked intention),
 * so the only hand-marking is for things the app can't see.
 */
export function DailyChecklist({ uid, days, todayCount, recallLine }: Props) {
  const { settings, update } = useSettings()
  const { tracking, start: startSleep } = useSleepTracker()
  // While a night is tracked this stays on the evening it started, even past midnight
  const today = useCheckDay()
  const [logs, setLogs] = useState<SleepLog[] | null>(null)
  const [signs, setSigns] = useState<DreamSign[]>([])
  const scanned = useScannedSigns()
  const [editingIntention, setEditingIntention] = useState(false)
  const [customizing, setCustomizing] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchSleepLogs(14).then((rows) => { if (!cancelled) setLogs(rows) }).catch(() => { if (!cancelled) setLogs([]) })
    fetchTags().then((tags) => { if (!cancelled) setSigns(signsFromTags(tags)) }).catch(() => {})
    return () => { cancelled = true }
  }, [])

  const marks = settings.checklistMarks?.date === today ? settings.checklistMarks.keys : []
  const marked = (k: ChecklistKey) => marks.includes(k)
  function setMark(k: ChecklistKey, on: boolean) {
    const keys = on ? [...new Set([...marks, k])] : marks.filter((m) => m !== k)
    update({ checklistMarks: keys.length ? { date: today, keys } : null })
  }

  const plan = settings.practiceNights
  const todayPractice = days.find((d) => d.date === today)
  const sleepLog = logs?.find((l) => l.date === today) ?? null
  const rcCount = todayPractice?.rc_count ?? 0
  const sessionLogged = Boolean(todayPractice?.mild_at)
  const lastNightPlanned = plan.includes(parseLocalISO(addDays(today, -1)).getDay())
  const intentionSet = settings.tonightWrittenOn === today && settings.tonightText.trim().length > 0

  // Tonight's plan: the alarm item, or a line under the list. Between midnight and 4 a.m. "tonight"
  // is the night already underway, which the WBTB item covers; a tracked night is its own evening.
  const tonight = tracking?.day ?? upcomingEvening()
  const tonightPlanned = plan.includes(parseLocalISO(tonight).getDay()) && tonight === today
  const tonightDone = days.some((d) => d.date === addDays(tonight, 1) && d.mild_at)
  const next = nextPlannedEvening(plan)
  const wbtbPlan = useMemo(() => suggestWbtb(logs ?? [], settings.bedTime, settings.wakeTime), [logs, settings.bedTime, settings.wakeTime])
  // Counted from when the user actually went to bed, once a night is tracked
  const alarm = tracking
    ? clockTime(new Date(Math.round((Date.parse(tracking.start) + (SLEEP_LATENCY_MIN + wbtbPlan.sleepMin) * 60_000) / 300_000) * 300_000))
    : wbtbPlan.alarm

  const scan = signOfDay(scanned, today)
  const sign = scan ? null : signOfDay(signs, today)
  const trigger = scan?.name ?? sign?.name ?? `whenever ${genericTrigger(today)}`

  const hidden = new Set(settings.checklistHidden)
  const hour = new Date().getHours()
  // "This morning" prompts make no sense on a list held over from the evening
  const morning = !tracking && hour < 10

  const rows: { key: ChecklistKey; done: boolean; node: ReactNode }[] = []

  if (!hidden.has('dreams')) {
    const done = todayCount > 0 || marked('dreams')
    rows.push({
      key: 'dreams',
      done,
      node: (
        <Row
          done={done}
          title="Write down your dreams"
          detail={
            todayCount > 0 ? (
              `${todayCount} ${todayCount === 1 ? 'entry' : 'entries'} for today`
            ) : marked('dreams') ? (
              <>Nothing came back today. <TextButton onClick={() => setMark('dreams', false)}>Undo</TextButton></>
            ) : (
              <>{recallLine ?? 'Even one image is enough.'} <TextButton onClick={() => setMark('dreams', true)}>Nothing came back</TextButton></>
            )
          }
          action={
            todayCount > 0 ? (
              <Link to="/capture" className="btn btn-ghost text-sm"><Plus size={14} /> Add</Link>
            ) : !marked('dreams') ? (
              <Link to="/capture" className="btn btn-primary text-sm">Write</Link>
            ) : null
          }
        />
      ),
    })
  }

  if (!hidden.has('sleep')) {
    const done = Boolean(sleepLog)
    const inBed = sleepLog ? timeInBed(sleepLog.bed_time, sleepLog.wake_time) : null
    const tracked = trackedTimesFor(settings.lastSleep, today)
    rows.push({
      key: 'sleep',
      done,
      node: (
        <Row
          done={done}
          title="Log last night’s sleep"
          detail={
            sleepLog
              ? [inBed != null && `${fmtMinutes(inBed)} in bed`, sleepLog.rested != null && `rested ${sleepLog.rested}/5`, `${checklistDone(sleepLog)}/${SLEEP_CHECKLIST.length} habits`].filter(Boolean).join(' · ')
              : tracked
                ? <>In bed <span className="text-fg tabular-nums">{tracked.bed}–{tracked.wake}</span> ({fmtMinutes(tracked.minutes)}), tracked. Add how rested you feel.</>
                : 'Bed time, wake-up, how rested. Under a minute.'
          }
          action={
            <Link to="/sleep" className={clsx('btn text-sm', done ? 'btn-ghost' : 'btn-primary')}>{done ? 'Edit' : 'Log'}</Link>
          }
        />
      ),
    })
  }

  // Only the morning after a planned night, or when a session or WBTB was logged anyway
  if (!hidden.has('wbtb') && (lastNightPlanned || sessionLogged || sleepLog?.wbtb || marked('wbtb'))) {
    const done = sessionLogged || Boolean(sleepLog?.wbtb) || marked('wbtb')
    rows.push({
      key: 'wbtb',
      done,
      node: (
        <Row
          done={done}
          title="WBTB + MILD session"
          detail={
            sessionLogged ? (
              'Night session logged.'
            ) : sleepLog?.wbtb ? (
              'Marked in your sleep log.'
            ) : marked('wbtb') ? (
              <>Done without the app. <TextButton onClick={() => setMark('wbtb', false)}>Undo</TextButton></>
            ) : morning ? (
              <>Last night was a practice night. <TextButton onClick={() => setMark('wbtb', true)}>I did it</TextButton></>
            ) : (
              'Last night was a practice night.'
            )
          }
          action={
            done ? null : morning ? (
              <Link to="/night" className="btn btn-primary text-sm"><MoonStar size={14} /> Start</Link>
            ) : (
              <button type="button" className="btn text-sm" onClick={() => setMark('wbtb', true)}>I did it</button>
            )
          }
        />
      ),
    })
  }

  if (!hidden.has('rc')) {
    const goal = Math.max(1, settings.rcGoal)
    const done = rcCount >= goal
    rows.push({
      key: 'rc',
      done,
      node: (
        <Row
          done={done}
          title={<>Reality checks <span className={clsx('tabular-nums font-normal', done ? 'text-accent' : 'text-muted')}>· {rcCount} of {goal}</span></>}
          detail={<>Trigger: <span className="text-fg">{trigger}</span>. Ask if you’re dreaming, pinch your nose and try to breathe.</>}
          action={
            <div className="flex items-center gap-1">
              {rcCount > 0 && (
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => addRealityCheck(uid, today, -1)} aria-label="Take one back" title="Take one back">
                  <Undo2 size={15} />
                </button>
              )}
              <button type="button" className={clsx('btn text-sm', done ? 'btn-ghost' : 'btn-primary')} onClick={() => addRealityCheck(uid, today, 1)} aria-label="Count a reality check">
                <Plus size={14} /> 1
              </button>
            </div>
          }
        />
      ),
    })
  }

  if (!hidden.has('intention')) {
    rows.push({
      key: 'intention',
      done: intentionSet,
      node: (
        <Row
          done={intentionSet}
          title="Set tonight’s intention"
          detail={intentionSet ? <span className="text-fg">“{settings.tonightText.trim()}”</span> : 'One short line to hold as you fall asleep.'}
          action={
            editingIntention ? null : (
              <button type="button" className={clsx('btn text-sm', intentionSet ? 'btn-ghost' : 'btn-primary')} onClick={() => setEditingIntention(true)}>
                {intentionSet ? 'Edit' : 'Set'}
              </button>
            )
          }
          below={editingIntention ? <IntentionInput onDone={() => setEditingIntention(false)} /> : null}
        />
      ),
    })
  }

  // The evening before a practice night's wake-up: the app can't see a phone alarm, so it's marked by hand
  const alarmRow = !hidden.has('alarm') && tonightPlanned
  if (alarmRow) {
    const done = tonightDone || marked('alarm')
    rows.push({
      key: 'alarm',
      done,
      node: (
        <Row
          done={done}
          title={<>Set the WBTB alarm <span className={clsx('tabular-nums font-normal', done ? 'text-accent' : 'text-muted')}>· {alarm}</span></>}
          detail={
            tonightDone ? (
              'Tonight’s WBTB session is logged.'
            ) : marked('alarm') ? (
              <>Set for <span className="text-fg tabular-nums">{alarm}</span>. When it rings, open the night session. <TextButton onClick={() => setMark('alarm', false)}>Undo</TextButton></>
            ) : (
              <>Tonight is a WBTB night. Set an alarm for <span className="font-semibold text-fg tabular-nums">{alarm}</span>, about {fmtMinutes(wbtbPlan.sleepMin)} into your sleep.</>
            )
          }
          action={
            tonightDone ? null : done ? (
              <Link to="/night" className="btn btn-ghost text-sm"><MoonStar size={14} /> Night session</Link>
            ) : (
              <button type="button" className="btn btn-primary text-sm" onClick={() => setMark('alarm', true)}><AlarmClock size={14} /> It’s set</button>
            )
          }
        />
      ),
    })
  }

  // From the evening on, and on into the small hours for a late night not yet tracked
  if (!hidden.has('bed') && (tracking || hour >= 18 || hour < NEW_DAY_HOUR)) {
    rows.push({
      key: 'bed',
      done: Boolean(tracking),
      node: (
        <Row
          done={Boolean(tracking)}
          title="Go to sleep"
          detail={
            tracking ? (
              <>In bed since <span className="text-fg tabular-nums">{clockTime(tracking.start)}</span>. Tap <span className="text-fg">I’m up</span> at the top when you wake.</>
            ) : hour < NEW_DAY_HOUR ? (
              <>Still up? Tap when you’re in bed and this list goes back to {fmtDate(addDays(today, -1), 'EEEE')}’s.</>
            ) : (
              'Tap when you’re in bed. This list stays on today until you’re up.'
            )
          }
          action={
            tracking ? null : (
              <button type="button" className="btn btn-primary text-sm" onClick={startSleep}><BedDouble size={14} /> In bed</button>
            )
          }
        />
      ),
    })
  }

  const doneCount = rows.filter((r) => r.done).length
  // Tonight's plan under the list; on a practice evening the alarm item says it instead
  const footer: ReactNode = hidden.has('wbtb') || alarmRow ? null : !plan.length ? (
    <>No WBTB nights planned. <Link to="/practice" className={LINK}>Plan your week</Link> — two or three nights is plenty.</>
  ) : tonightPlanned && tonightDone ? (
    'Tonight’s WBTB session is logged.'
  ) : tonightPlanned ? (
    <>Tonight is a WBTB night. Set an alarm for <span className="font-semibold text-fg tabular-nums">{alarm}</span>, then open the night session when it rings.</>
  ) : next ? (
    <>Next WBTB night: <span className="font-semibold text-fg">{fmtDate(next, 'EEEE')}</span>. Tonight, just sleep.</>
  ) : null
  const allDone = rows.length > 0 && doneCount === rows.length

  return (
    <section className="card mb-4" aria-labelledby="today-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="today-heading" className="font-semibold">Today</h2>
        <div className="flex items-center gap-1">
          {rows.length > 0 && (
            <span className={clsx('text-sm tabular-nums', allDone ? 'text-accent font-medium' : 'text-muted')}>
              {allDone ? 'All done' : `${doneCount} of ${rows.length} done`}
            </span>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setCustomizing((c) => !c)}
            aria-expanded={customizing}
            aria-label="Choose what's on the list"
            title="Choose what's on the list"
          >
            <Settings2 size={15} />
          </button>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: 'var(--bg-elev-2)' }} aria-hidden>
          <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${(doneCount / rows.length) * 100}%`, background: 'var(--accent)' }} />
        </div>
      )}

      {customizing && (
        <div className="rounded-xl p-3.5 mt-4 grid gap-3 fade-in" style={{ background: 'var(--bg-elev-2)', border: '1px solid var(--border)' }}>
          <p className="text-xs text-muted">Show on the list:</p>
          {ITEMS.map((item) => (
            <div key={item.key}>
              <Switch
                checked={!hidden.has(item.key)}
                onChange={(on) => update({ checklistHidden: on ? settings.checklistHidden.filter((k) => k !== item.key) : [...settings.checklistHidden, item.key] })}
                label={item.label}
              />
              <p className="text-[11px] text-faint mt-0.5">{item.hint}</p>
            </div>
          ))}
          <p className="text-xs text-muted">
            Reality-check goal and practice nights are set on <Link to="/practice" className={LINK}>Practice</Link>.
          </p>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-muted mt-3">Everything is turned off. Use the settings button to bring items back.</p>
      ) : (
        <ul className="mt-2">{rows.map((r) => <li key={r.key}>{r.node}</li>)}</ul>
      )}

      {footer && (
        <div className="border-t mt-1 pt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2" style={{ borderColor: 'var(--border)' }}>
          <p className="text-xs text-muted min-w-0 flex-1 basis-56">{footer}</p>
          {tonightPlanned && !tonightDone && !alarmRow && (
            <Link to="/night" className="btn btn-ghost text-sm shrink-0"><MoonStar size={14} /> Night session</Link>
          )}
        </div>
      )}
    </section>
  )
}

function Row({ done, title, detail, action, below }: { done: boolean; title: ReactNode; detail: ReactNode; action?: ReactNode; below?: ReactNode }) {
  return (
    <div className="py-3 border-t first:border-t-0" style={{ borderColor: 'var(--border)' }}>
      <div className="flex items-center gap-3">
        <span
          className="h-6 w-6 rounded-full flex items-center justify-center shrink-0 transition-colors"
          style={done ? { background: 'var(--accent)', color: 'var(--accent-contrast)' } : { border: '1.5px solid var(--border-strong)' }}
          aria-hidden
        >
          {done && <Check size={14} strokeWidth={3} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className={clsx('text-sm font-medium', done && 'text-muted')}>
            <span className="sr-only">{done ? 'Done: ' : 'To do: '}</span>
            {title}
          </div>
          <div className="text-xs text-muted mt-0.5 break-words">{detail}</div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {below && <div className="mt-3 sm:pl-9">{below}</div>}
    </div>
  )
}

/** Readable on any accent: body text with an accent underline, rather than accent-colored text. */
const LINK = 'text-fg font-medium underline decoration-[var(--accent)] decoration-2 underline-offset-2 hover:decoration-[var(--text)] whitespace-nowrap'

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={LINK} onClick={onClick}>
      {children}
    </button>
  )
}

/** Edits a copy, so Cancel leaves tonight's intention as it was. */
function IntentionInput({ onDone }: { onDone: () => void }) {
  const { settings, update } = useSettings()
  const today = useCheckDay()
  const [draft, setDraft] = useState(settings.tonightText)
  const text = draft.trim()

  function lock() {
    if (!text) return
    update({ tonightText: text, tonightWrittenOn: today })
    onDone()
  }

  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <input
        className="input flex-1"
        placeholder="When I see a clock, I’ll ask if I’m dreaming"
        value={draft}
        autoFocus
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            lock()
          }
          if (e.key === 'Escape') onDone()
        }}
      />
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" disabled={!text} onClick={lock}><Check size={16} /> Lock for tonight</button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>Cancel</button>
      </div>
    </div>
  )
}

/** A moment in this morning's dream where you could have noticed you were dreaming. */
export function MissedCue({ recent }: { recent: Dream[] }) {
  const today = useCheckDay()
  const missed = useMemo(() => findNearMisses(recent.filter((d) => d.date === today), 1)[0] ?? null, [recent, today])
  if (!missed) return null
  return (
    <Link
      to={`/dream/${missed.dream.id}`}
      className="card card-hover block mb-4 text-sm"
    >
      <span className="text-[11px] uppercase tracking-wide text-faint block mb-0.5">Missed cue this morning · {missed.moments[0].label.toLowerCase()}</span>
      <span className="break-words">“{missed.moments[0].text}”</span>
      <span className="text-xs text-muted block mt-1">That was your chance to notice. Rehearse catching it in tonight’s session.</span>
    </Link>
  )
}
