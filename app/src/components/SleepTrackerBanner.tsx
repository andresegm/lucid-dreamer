import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Moon, Sun, X } from 'lucide-react'
import { fmtDate } from '@/lib/format'
import { fmtMinutes } from '@/lib/sleep'
import { STALE_AFTER_MIN, clockTime, minutesBetween, useSleepTracker, wakeAt } from '@/lib/sleepTracker'
import { showToast } from '@/lib/toast'

/**
 * Shown on every page while a night is being tracked, so the app stays usable (night sessions,
 * writing a dream at 4 a.m.) and "I'm up" is always one tap away.
 */
export function SleepTrackerBanner() {
  const navigate = useNavigate()
  const { tracking, stop, cancel } = useSleepTracker()
  const [now, setNow] = useState(() => new Date())
  const [wake, setWake] = useState('')

  useEffect(() => {
    if (!tracking) return
    const t = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(t)
  }, [tracking])

  if (!tracking) return null

  const elapsed = minutesBetween(tracking.start, now)
  const stale = elapsed > STALE_AFTER_MIN
  const night = fmtDate(tracking.day, 'EEEE')

  function finish(end?: Date) {
    const done = stop(end)
    if (!done) return
    setWake('')
    const inBed = fmtMinutes(minutesBetween(done.start, done.end))
    showToast(`In bed ${clockTime(done.start)}–${clockTime(done.end)} (${inBed}). Your sleep log has the times.`, {
      label: 'Log sleep',
      run: () => navigate(`/sleep?date=${done.date}`),
    })
  }

  function discard() {
    if (window.confirm('Stop tracking without saving bed and wake times?')) cancel()
  }

  return (
    <div
      className="card mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 fade-in"
      style={{ padding: '.7rem 1rem', borderColor: 'color-mix(in srgb, var(--accent) 35%, transparent)' }}
      role="status"
    >
      <span className="h-8 w-8 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'color-mix(in srgb, var(--accent) 20%, transparent)', color: 'var(--accent)' }}>
        <Moon size={16} />
      </span>
      <div className="min-w-0 flex-1 basis-48 text-sm">
        {stale ? (
          <>
            <span className="font-medium">Still tracking {night} night</span>
            <span className="block text-xs text-muted">In bed since {clockTime(tracking.start)}, {fmtMinutes(elapsed)} ago. When did you wake up?</span>
          </>
        ) : (
          <>
            <span className="font-medium">In bed since <span className="tabular-nums">{clockTime(tracking.start)}</span></span>
            <span className="block text-xs text-muted">{elapsed < 1 ? 'Just now' : `${fmtMinutes(elapsed)} so far`} · Home stays on {night} until you’re up.</span>
          </>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {stale ? (
          <>
            <input type="time" className="input py-1.5 w-auto" value={wake} onChange={(e) => setWake(e.target.value)} aria-label="Wake-up time" />
            <button type="button" className="btn btn-primary text-sm" disabled={!wake} onClick={() => finish(wakeAt(tracking, wake))}>
              <Sun size={14} /> Save
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary text-sm" onClick={() => finish()}>
            <Sun size={14} /> I’m up
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-icon" onClick={discard} aria-label="Stop tracking without saving" title="Stop tracking without saving">
          <X size={15} />
        </button>
      </div>
    </div>
  )
}
