import { useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Spinner } from '@/components/ui'

export const PLUS_PRICE = '$30 a year'
export const PLUS_PITCH = `Everything in Lucid is free today. Plus is a paid plan we’re considering at ${PLUS_PRICE}: regular dream-sign scans, more voice recording, and the full practice tools. It isn’t on sale yet.`

/** Saves an email to supabase/plus-interest.sql, so there is a count of who would pay before anything is built. */
export function PlusInterest({ source, email: known = '' }: { source: 'landing' | 'settings'; email?: string }) {
  const [email, setEmail] = useState(known)
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (state === 'busy') return
    setState('busy')
    setError(null)
    const { error: err } = await supabase.rpc('join_plus_interest', { p_email: email.trim(), p_source: source })
    if (err) {
      setState('idle')
      // 22023 is the function's own "not an email"; anything else is on our side
      setError(err.code === '22023' ? 'Enter a valid email.' : 'Your email wasn’t saved. Try again in a little while.')
    } else setState('done')
  }

  if (state === 'done') {
    return (
      <p className="flex items-start gap-2 text-sm" role="status">
        <Check size={18} className="text-accent shrink-0" aria-hidden />
        <span>You’re on the list. We’ll write to {email.trim()} if Plus opens.</span>
      </p>
    )
  }
  return (
    <form onSubmit={submit}>
      <div className="flex flex-wrap gap-2">
        {!known && (
          <input
            className="input flex-1 min-w-[13rem]"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            placeholder="you@example.com"
            aria-label="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
        <button type="submit" className={known ? 'btn' : 'btn btn-primary'} disabled={state === 'busy'}>
          {state === 'busy' ? <Spinner /> : null} Tell me when Plus opens
        </button>
      </div>
      {error && <p className="text-sm text-danger mt-2" role="alert">{error}</p>}
      <p className="text-xs text-muted mt-2">{known ? `We’ll use ${known}, only for this.` : 'No card, no commitment. Your email is used only for this.'} <Link to="/privacy" className="underline underline-offset-2 hover:text-fg">Privacy</Link></p>
    </form>
  )
}
