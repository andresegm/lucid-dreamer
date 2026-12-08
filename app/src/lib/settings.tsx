import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { SortOrder } from './types'
import type { Granularity, Range } from './stats'
import type { SleepTracking, TrackedSleep } from './sleepTracker'
import { fetchProfile, saveProfile } from './api'
import { configError, supabase } from './supabase'

export type Theme = 'dark' | 'light' | 'system'
export type Density = 'comfortable' | 'compact'
/** auto = add matching tags while you write; suggest = show them as one-click chips; off = manual only */
export type AutoTagMode = 'auto' | 'suggest' | 'off'
export type StatsPanel = 'recall' | 'lucid' | 'patterns'

export interface Settings {
  autoTag: AutoTagMode
  accent: string
  theme: Theme
  density: Density
  pageSize: number
  defaultSort: SortOrder
  showNotesInList: boolean
  showPreview: boolean
  lockTimeoutMin: number // 0 = never auto-lock
  tonightText: string
  tonightWrittenOn: string | null
  /** Salted SHA-256 of the locked-tags passcode; null when none is set. */
  tagPinHash: string | null
  tagPinSalt: string | null
  wakeTime: string // HH:MM, for calendar reminders
  bedTime: string
  /** Evenings planned for WBTB + MILD, as weekday numbers (0 = Sunday). */
  practiceNights: number[]
  /** Reality checks to aim for each day. */
  rcGoal: number
  /** Reality-check calendar nudges per day; 0 = none. */
  rcNudges: number
  /** Home's daily checklist items the user turned off. */
  checklistHidden: string[]
  /** Items marked by hand on `date` ("nothing came back", WBTB done without the app). Stale dates are ignored. */
  checklistMarks: { date: string; keys: string[] } | null
  /** Random dream picks only among dreams with these tag ids; empty = every dream. */
  randomTags: string[]
  /** With several random tags: a dream needs any one of them, or all of them. */
  randomTagMode: 'any' | 'all'
  /** A night in progress, from "Going to sleep" until "I'm up"; null when not tracking. */
  sleepTracking: SleepTracking | null
  /** The last tracked night, so that morning's sleep log can take its bed and wake times. */
  lastSleep: TrackedSleep | null
  /** Settings' master switch: hidden text shows in every dream until it is turned off (passcode both ways). */
  hiddenTextVisible: boolean
}

export interface StatsPrefs {
  range: Range
  /** Count notes as remembered mornings (streaks, recall rate, calendar). */
  includeNotes: boolean
  granularity: Granularity | 'auto'
  panel: StatsPanel
  /** Patterns tab: every dream, or only lucid and semi-lucid ones. */
  patternsScope: PatternsScope
}

export type PatternsScope = 'all' | 'lucid'

export const ACCENT_PRESETS: { name: string; hex: string }[] = [
  { name: 'Violet', hex: '#7c6cf6' },
  { name: 'Indigo', hex: '#5b7cfa' },
  { name: 'Aqua', hex: '#38bdf8' },
  { name: 'Mint', hex: '#34d399' },
  { name: 'Gold', hex: '#f6b26c' },
  { name: 'Coral', hex: '#fb7185' },
  { name: 'Rose', hex: '#e879f9' },
  { name: 'Slate', hex: '#94a3b8' },
]

export const DEFAULT_SETTINGS: Settings = {
  autoTag: 'auto',
  accent: '#7c6cf6',
  theme: 'dark',
  density: 'comfortable',
  pageSize: 20,
  defaultSort: 'newest',
  showNotesInList: true,
  showPreview: true,
  lockTimeoutMin: 0,
  tonightText: '',
  tonightWrittenOn: null,
  tagPinHash: null,
  tagPinSalt: null,
  wakeTime: '07:00',
  bedTime: '22:30',
  practiceNights: [],
  rcGoal: 5,
  rcNudges: 0,
  checklistHidden: [],
  checklistMarks: null,
  randomTags: [],
  randomTagMode: 'any',
  sleepTracking: null,
  lastSleep: null,
  hiddenTextVisible: false,
}

export const DEFAULT_STATS_PREFS: StatsPrefs = {
  range: 'all',
  includeNotes: false,
  granularity: 'auto',
  panel: 'lucid',
  patternsScope: 'all',
}

const KEY = 'ldj.settings.v1'
const STATS_KEY = 'ldj.stats.prefs'

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v))

function mergeSettings(raw: unknown): Settings {
  if (!isRecord(raw)) return { ...DEFAULT_SETTINGS }
  const merged = { ...DEFAULT_SETTINGS, ...(raw as Partial<Settings>) }
  if (!Array.isArray(merged.practiceNights)) merged.practiceNights = []
  if (!Array.isArray(merged.checklistHidden)) merged.checklistHidden = []
  if (!Array.isArray(merged.randomTags)) merged.randomTags = []
  if (merged.randomTagMode !== 'any' && merged.randomTagMode !== 'all') merged.randomTagMode = 'any'
  merged.hiddenTextVisible = merged.hiddenTextVisible === true
  const tracking = merged.sleepTracking as Partial<SleepTracking> | null
  if (!isRecord(tracking) || !isTime(tracking.start) || !isDay(tracking.day)) merged.sleepTracking = null
  const last = merged.lastSleep as Partial<TrackedSleep> | null
  if (!isRecord(last) || !isTime(last.start) || !isTime(last.end) || !isDay(last.date)) merged.lastSleep = null
  const marks = merged.checklistMarks
  if (!isRecord(marks) || typeof marks.date !== 'string' || !Array.isArray(marks.keys)) merged.checklistMarks = null
  return merged
}

function mergeStats(raw: unknown): StatsPrefs {
  if (!isRecord(raw)) return { ...DEFAULT_STATS_PREFS }
  // `series` (lucidity chips, since removed) may still be in saved prefs; it's dropped here
  const { series: _old, ...rest } = raw
  void _old
  const merged = { ...DEFAULT_STATS_PREFS, ...(rest as Partial<StatsPrefs>) }
  if (merged.patternsScope !== 'all' && merged.patternsScope !== 'lucid') merged.patternsScope = 'all'
  return merged
}

function hasKeys(v: unknown): boolean {
  return isRecord(v) && Object.keys(v).length > 0
}

function loadSettings(): Settings {
  try {
    return mergeSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

function loadStats(): StatsPrefs {
  try {
    return mergeStats(JSON.parse(localStorage.getItem(STATS_KEY) ?? 'null'))
  } catch {
    return { ...DEFAULT_STATS_PREFS }
  }
}

function contrastFor(hex: string): string {
  const c = hex.replace('#', '')
  if (c.length !== 6) return '#ffffff'
  const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.62 ? '#0b0d12' : '#ffffff'
}

function applyToDocument(s: Settings) {
  const root = document.documentElement
  root.style.setProperty('--accent', s.accent)
  root.style.setProperty('--accent-contrast', contrastFor(s.accent))
  const resolved: 'dark' | 'light' =
    s.theme === 'system' ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : s.theme
  root.dataset.theme = resolved
  root.dataset.density = s.density
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#f5f6fa' : '#0b0d12')
}

interface Ctx {
  settings: Settings
  statsPrefs: StatsPrefs
  update: (patch: Partial<Settings>) => void
  updateStats: (patch: Partial<StatsPrefs>) => void
  reset: () => void
}
const SettingsContext = createContext<Ctx | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [statsPrefs, setStatsPrefs] = useState<StatsPrefs>(loadStats)
  const userId = useRef<string | null>(null)
  const ready = useRef(false)
  const gen = useRef(0)
  const settingsRef = useRef(settings)
  const statsRef = useRef(statsPrefs)
  settingsRef.current = settings
  statsRef.current = statsPrefs

  useEffect(() => {
    applyToDocument(settings)
    try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* ignore */ }
  }, [settings])

  useEffect(() => {
    try { localStorage.setItem(STATS_KEY, JSON.stringify(statsPrefs)) } catch { /* ignore */ }
  }, [statsPrefs])

  useEffect(() => {
    if (settings.theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const h = () => applyToDocument(settings)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [settings])

  useEffect(() => {
    let cancelled = false
    if (configError) {
      ready.current = true
      return
    }

    async function hydrate(uid: string | null) {
      const mine = ++gen.current
      userId.current = uid
      ready.current = false
      if (!uid) {
        ready.current = true
        return
      }
      try {
        const row = await fetchProfile()
        if (cancelled || mine !== gen.current) return
        const remoteSettings = hasKeys(row?.settings)
        const remoteStats = hasKeys(row?.stats)
        if (remoteSettings) setSettings(mergeSettings(row!.settings))
        if (remoteStats) setStatsPrefs(mergeStats(row!.stats))
        if (!remoteSettings || !remoteStats) {
          await saveProfile({
            settings: remoteSettings ? mergeSettings(row!.settings) : settingsRef.current,
            stats: remoteStats ? mergeStats(row!.stats) : statsRef.current,
          })
        }
      } catch {
        /* stay on the device cache */
      } finally {
        if (!cancelled && mine === gen.current) ready.current = true
      }
    }

    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) void hydrate(data.session?.user.id ?? null)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user.id ?? null
      if (uid === userId.current && ready.current) return
      void hydrate(uid)
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [])

  // Privacy switches save at once: a "turn it off" lost to a quickly closed app would come back on
  const savedPrivacy = useRef(settings.hiddenTextVisible)
  useEffect(() => {
    if (!ready.current || !userId.current) return
    const urgent = savedPrivacy.current !== settings.hiddenTextVisible
    const t = window.setTimeout(() => {
      savedPrivacy.current = settings.hiddenTextVisible
      void saveProfile({ settings, stats: statsPrefs }).catch(() => {})
    }, urgent ? 0 : 400)
    return () => window.clearTimeout(t)
  }, [settings, statsPrefs])

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), [])
  const updateStats = useCallback((patch: Partial<StatsPrefs>) => {
    setStatsPrefs((s) => ({ ...s, ...patch }))
  }, [])
  // "Reset appearance" only: the passcode, reminder times and tonight's intention are not looks
  const reset = useCallback(() => setSettings((s) => ({
    ...s,
    accent: DEFAULT_SETTINGS.accent,
    theme: DEFAULT_SETTINGS.theme,
    density: DEFAULT_SETTINGS.density,
    pageSize: DEFAULT_SETTINGS.pageSize,
    defaultSort: DEFAULT_SETTINGS.defaultSort,
    showNotesInList: DEFAULT_SETTINGS.showNotesInList,
    showPreview: DEFAULT_SETTINGS.showPreview,
  })), [])

  const value = useMemo<Ctx>(
    () => ({ settings, statsPrefs, update, updateStats, reset }),
    [settings, statsPrefs, update, updateStats, reset],
  )
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}
