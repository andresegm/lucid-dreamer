import { useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Spinner } from '@/components/ui'

/** Saves a message to supabase/contact.sql, so people can write without an address being published. */
export function ContactForm({ email: known = '' }: { email?: string }) {
  const [email, setEmail] = useState(known)
  const [message, setMessage] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (state === 'busy') return
    setState('busy')
    setError(null)
    const { error: err } = await supabase.rpc('send_contact_message', { p_email: email.trim(), p_message: message.trim() })
    if (err) {
      setState('idle')
      // 22023 is the function's own message about what to fix; anything else is on our side
      setError(err.code === '22023' ? err.message : 'Your message wasn’t sent. It’s still here; try again in a little while.')
    } else setState('done')
  }

  if (state === 'done') {
    return (
      <p className="card flex items-start gap-2 text-fg" role="status">
        <Check size={18} className="text-accent shrink-0 mt-1" aria-hidden />
        <span>Message sent. We’ll reply to {email.trim()}.</span>
      </p>
    )
  }
  return (
    <form onSubmit={submit} className="card grid gap-3">
      <label className="block">
        <span className="label">Your email, for the reply</span>
        <input className="input" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block">
        <span className="label">Message</span>
        <textarea className="input min-h-[8rem]" required maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} />
      </label>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary justify-self-start" disabled={state === 'busy' || !message.trim()}>
        {state === 'busy' ? <Spinner /> : null} Send message
      </button>
    </form>
  )
}
