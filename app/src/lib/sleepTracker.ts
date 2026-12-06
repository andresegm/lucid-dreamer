import { useCallback } from 'react'
import { addDays as addDaysFn } from 'date-fns'
import { localISO, parseLocalISO, todayISO } from './format'
import { useSettings } from './settings'
import { showToast } from './toast'

/** A night in progress: started when the user said they were going to sleep. */
export interface SleepTracking {
  /** When "Going to sleep" was tapped (ISO timestamp). */
  start: string
  /** The evening this night belongs to (`YYYY-MM-DD`); Home stays on this day's list until "I'm up". */
  day: string
}

/** The last finished night, kept so the morning's sleep log can be filled from it. */
export interface TrackedSleep {
  start: string
  end: string
  /** The morning the night ended on, the date its sleep log uses. */
  date: string
}

/** Going to sleep before this hour counts toward the previous evening. */
export const NEW_DAY_HOUR = 6
/** Shorter than this and "I'm up" was most likely a mistaken start, so nothing goes to the sleep log. */
export const MIN_TRACKED_MIN = 15
/** Longer than this and the user most likely forgot to stop; they're asked when they woke instead. */
export const STALE_AFTER_MIN = 16 * 60

/** The evening a night started at `now` belongs to. */
export function bedDay(now = new Date()): string {
  const day = localISO(now)
  return now.getHours() < NEW_DAY_HOUR ? localISO(addDaysFn(parseLocalISO(day), -1)) : day
}

/** The morning after the evening `day`. */
export function morningAfter(day: string): string {
  return localISO(addDaysFn(parseLocalISO(day), 1))
}

/** `HH:MM` on the user's clock. */
export function clockTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function minutesBetween(a: string | Date, b: string | Date): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000)
}

/** The wake-up moment for a stale night: `hhmm` on the morning after the bed day (a day later if that's before bed). */
export function wakeAt(t: SleepTracking, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number)
  const d = parseLocalISO(morningAfter(t.day))
  d.setHours(h, m, 0, 0)
  if (d.getTime() <= new Date(t.start).getTime()) d.setDate(d.getDate() + 1)
  return d
}

/**
 * The day the daily checklist and reality checks count toward. Midnight doesn't end the day:
 * a tracked night keeps the evening it started on until "I'm up", and an untracked one holds the
 * previous day until NEW_DAY_HOUR, unless a tracked night already ended this morning.
 */
export function checkDay(tracking: SleepTracking | null, last: TrackedSleep | null, now = new Date()): string {
  if (tracking) return tracking.day
  const today = localISO(now)
  if (now.getHours() >= NEW_DAY_HOUR) return today
  const upToday = !!last && last.date === today && localISO(new Date(last.end)) === today
  return upToday ? today : bedDay(now)
}

export function useCheckDay(): string {
  const { settings } = useSettings()
  return checkDay(settings.sleepTracking, settings.lastSleep)
}

/** The date a dream written now belongs to: the morning a tracked night ends on, otherwise today. */
export function useDreamDate(): string {
  const { settings } = useSettings()
  return settings.sleepTracking ? morningAfter(settings.sleepTracking.day) : todayISO()
}

/** Bed and wake times for a sleep log on `date`, when the last tracked night ended that morning. */
export function trackedTimesFor(last: TrackedSleep | null, date: string): { bed: string; wake: string; minutes: number } | null {
  if (!last || last.date !== date) return null
  return { bed: clockTime(last.start), wake: clockTime(last.end), minutes: minutesBetween(last.start, last.end) }
}

export function useSleepTracker() {
  const { settings, update } = useSettings()
  const tracking = settings.sleepTracking

  const start = useCallback(() => {
    const now = new Date()
    update({ sleepTracking: { start: now.toISOString(), day: bedDay(now) } })
  }, [update])

  /** Stop the night at `end` (now by default). Returns the morning's date when it was long enough to keep. */
  const stop = useCallback((end: Date = new Date()): TrackedSleep | null => {
    if (!tracking) return null
    const minutes = minutesBetween(tracking.start, end)
    if (minutes < MIN_TRACKED_MIN) {
      update({ sleepTracking: null })
      showToast(`Stopped after ${Math.max(0, minutes)} min, too short to count as a night.`)
      return null
    }
    const night: TrackedSleep = { start: tracking.start, end: end.toISOString(), date: morningAfter(tracking.day) }
    update({ sleepTracking: null, lastSleep: night })
    return night
  }, [tracking, update])

  const cancel = useCallback(() => update({ sleepTracking: null }), [update])

  return { tracking, start, stop, cancel }
}
