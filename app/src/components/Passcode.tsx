import { useState, type FormEvent } from 'react'
import { useAuth } from '@/lib/auth'
import { useSettings } from '@/lib/settings'
import { supabase } from '@/lib/supabase'
import { Spinner } from '@/components/ui'

const PIN_RULE = /^\d{4,8}$/

async function hashPin(pin: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${pin}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export type PasscodeMode = 'enter' | 'set' | 'forgot'

/** The one privacy passcode: it guards locked tags and hidden text. */
export function usePasscode() {
  const { settings } = useSettings()
  return { hasPin: !!settings.tagPinHash && !!settings.tagPinSalt }
}

/**
 * Enter, choose, or reset (with the account password) the privacy passcode. `onDone` runs once the
 * passcode was entered or a new one saved. A reset never leaves the journal without one: it moves on to
 * choosing a new passcode, and Cancel keeps the old one.
 */
export function PasscodeForm({
  mode: initial,
  title,
  hint,
  onDone,
  onCancel,
}: {
  mode: PasscodeMode
  title?: string
  hint?: string
  onDone: () => void
  onCancel: () => void
}) {
  const { settings, update } = useSettings()
  const { email } = useAuth()
  const hasPin = !!settings.tagPinHash && !!settings.tagPinSalt
  const [mode, setMode] = useState<PasscodeMode>(initial === 'enter' && !hasPin ? 'set' : initial)
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [reset, setReset] = useState(false)

  function go(next: PasscodeMode) {
    setMode(next)
    setPin('')
    setPin2('')
    setPassword('')
    setNote(null)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setNote(null)
    setBusy(true)
    try {
      if (mode === 'enter') {
        if ((await hashPin(pin, settings.tagPinSalt!)) !== settings.tagPinHash) return setNote('That passcode doesn’t match.')
        onDone()
      } else if (mode === 'set') {
        if (!PIN_RULE.test(pin)) return setNote('Use 4 to 8 digits.')
        if (pin !== pin2) return setNote('The two passcodes don’t match.')
        const salt = crypto.randomUUID()
        update({ tagPinSalt: salt, tagPinHash: await hashPin(pin, salt) })
        onDone()
      } else {
        if (!email) return setNote('Sign in again to reset the passcode.')
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) return setNote('That isn’t your account password.')
        setReset(true)
        go('set')
      }
    } finally {
      setBusy(false)
    }
  }

  const heading = mode === 'forgot'
    ? 'Reset with your account password'
    : mode === 'set'
      ? reset ? 'Choose a new passcode' : hasPin ? 'New passcode' : (title ?? 'Choose a passcode')
      : (title ?? 'Enter your passcode')

  return (
    <form onSubmit={(e) => void submit(e)} className="grid gap-2">
      <div className="text-sm font-medium">{heading}</div>
      {hint && mode !== 'forgot' && <p className="text-xs text-muted">{hint}</p>}
      {mode === 'forgot' ? (
        <input className="input" type="password" autoComplete="current-password" autoFocus placeholder="Account password" value={password} onChange={(e) => setPassword(e.target.value)} />
      ) : (
        <input className="input" type="password" inputMode="numeric" autoComplete="off" autoFocus maxLength={8} placeholder={mode === 'set' ? '4 to 8 digits' : 'Passcode'} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
      )}
      {mode === 'set' && (
        <input className="input" type="password" inputMode="numeric" autoComplete="off" maxLength={8} placeholder="Repeat it" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} />
      )}
      {mode === 'set' && <p className="text-xs text-faint">Needed to see locked tags and hidden text. If you forget it, your account password resets it.</p>}
      {note && <p className="text-sm text-danger">{note}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : null} {mode === 'set' ? 'Save passcode' : mode === 'forgot' ? 'Continue' : 'Unlock'}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        {mode === 'enter' && <button type="button" className="text-xs text-muted hover:text-fg ml-auto" onClick={() => go('forgot')}>Forgot passcode?</button>}
      </div>
    </form>
  )
}
