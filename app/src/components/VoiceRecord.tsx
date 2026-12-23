import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import clsx from 'clsx'
import {
  fetchVoiceQuota,
  MAX_RECORD_MS,
  startRecorder,
  transcribeBlob,
  voiceSupported,
  VOICE_DAILY_LIMIT,
  type Recorder,
  type VoiceQuota,
} from '@/lib/voice'
import { Spinner } from '@/components/ui'

function fmtElapsed(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function limitMessage() {
  return `Each account can record twice a day (${VOICE_DAILY_LIMIT} × 5 min).`
}

export function VoiceRecord({
  onTranscript,
  variant = 'default',
}: {
  onTranscript: (text: string) => void
  /** Icon-only control for chat-style composers. */
  variant?: 'default' | 'icon'
}) {
  const rec = useRef<Recorder | null>(null)
  const finishing = useRef(false)
  const [phase, setPhase] = useState<'idle' | 'recording' | 'transcribing'>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [quota, setQuota] = useState<VoiceQuota | null>(null)
  const supported = voiceSupported()
  const remaining = quota?.remaining ?? VOICE_DAILY_LIMIT
  const atLimit = remaining <= 0

  useEffect(() => {
    void fetchVoiceQuota().then(setQuota)
  }, [])

  async function finish() {
    if (finishing.current) return
    finishing.current = true
    const r = rec.current
    rec.current = null
    setPhase('transcribing')
    try {
      const blob = r ? await r.stop() : null
      if (!blob || blob.size < 200) throw new Error('That take was empty. Hold a moment after you tap Record.')
      const { text, remaining: next } = await transcribeBlob(blob)
      onTranscript(text)
      if (typeof next === 'number') setQuota({ used: VOICE_DAILY_LIMIT - next, remaining: next, limit: VOICE_DAILY_LIMIT })
      else void fetchVoiceQuota().then(setQuota)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg)
      void fetchVoiceQuota().then(setQuota)
    } finally {
      finishing.current = false
      setPhase('idle')
    }
  }

  // The timer calls the latest finish (and through it the latest onTranscript), not the one from when recording began
  const finishRef = useRef(finish)
  finishRef.current = finish
  useEffect(() => {
    if (phase !== 'recording') return
    const id = window.setInterval(() => {
      const ms = rec.current?.elapsed() ?? 0
      setElapsed(ms)
      if (ms >= MAX_RECORD_MS) void finishRef.current()
    }, 250)
    return () => window.clearInterval(id)
  }, [phase])

  useEffect(() => () => { void rec.current?.stop() }, [])

  async function toggle() {
    if (phase === 'transcribing') return
    if (phase === 'recording') {
      setError(null)
      await finish()
      return
    }
    setError(null)
    try {
      const q = await fetchVoiceQuota()
      setQuota(q)
      if (q.remaining <= 0) {
        setError(limitMessage())
        return
      }
      rec.current = await startRecorder()
      finishing.current = false
      setElapsed(0)
      setPhase('recording')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(/denied|notallowed|permission/i.test(msg) ? 'Microphone access was blocked.' : msg)
    }
  }

  if (!supported) return null

  if (variant === 'icon') {
    const label = phase === 'transcribing'
      ? 'Transcribing'
      : phase === 'recording'
        ? `Stop recording ${fmtElapsed(elapsed)}`
        : atLimit
          ? 'Voice limit reached'
          : `Record · ${remaining} left today`
    const quotaHint = atLimit
      ? '0 left'
      : remaining === 1
        ? '1 left'
        : `${remaining} left`
    return (
      <div className="relative flex items-center gap-1.5">
        <span
          className={clsx('text-[11px] tabular-nums whitespace-nowrap', atLimit ? 'text-danger' : 'text-faint')}
          title={atLimit ? '2 recordings used today · resets tomorrow' : `${remaining} of ${VOICE_DAILY_LIMIT} voice recordings left today`}
        >
          {phase === 'recording' ? fmtElapsed(elapsed) : quotaHint}
        </span>
        <button
          type="button"
          className={clsx(
            'h-10 w-10 rounded-full flex items-center justify-center transition-colors',
            phase === 'recording' ? 'bg-danger/20 text-danger' : 'text-fg hover:bg-elev2',
          )}
          onClick={() => void toggle()}
          disabled={phase === 'transcribing' || (atLimit && phase === 'idle')}
          aria-pressed={phase === 'recording'}
          aria-label={label}
          title={label}
        >
          {phase === 'transcribing' ? <Spinner className="h-4 w-4" /> : phase === 'recording' ? <Square size={18} /> : <Mic size={20} />}
        </button>
        {error && (
          <span className="absolute left-0 right-0 top-full mt-0.5 text-[10px] text-danger text-right truncate">
            {error}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        className={clsx('btn', phase === 'recording' && 'btn-danger')}
        onClick={() => void toggle()}
        disabled={phase === 'transcribing' || (atLimit && phase === 'idle')}
        aria-pressed={phase === 'recording'}
      >
        {phase === 'transcribing' ? <Spinner /> : phase === 'recording' ? <Square size={16} /> : <Mic size={16} />}
        {phase === 'transcribing'
          ? 'Transcribing…'
          : phase === 'recording'
            ? `Stop · ${fmtElapsed(elapsed)} / ${fmtElapsed(MAX_RECORD_MS)}`
            : atLimit
              ? 'Limit reached'
              : 'Record'}
      </button>
      {phase === 'idle' && !error && (
        <p className="text-[11px] text-faint">
          {atLimit
            ? '2 recordings used today · resets tomorrow'
            : `Stops at 5 min · ${remaining} left today · transcribed by OpenAI`}
        </p>
      )}
      {error && <p className="text-xs text-danger max-w-xs text-right">{error}</p>}
    </div>
  )
}
