import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'

/** Keep in sync with founding_status() in supabase/founding.sql */
const FOUNDING_PLACES = 24
const KEEPS = 'night sessions, the full practice plan and one AI dream-sign scan a month'

/** The promise to the first accounts. Shown only once the database confirms a place is held or still open. */
export function FoundingOffer() {
  const [status, setStatus] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    void supabase.rpc('founding_status').then(({ data, error }) => { if (!cancelled && !error) setStatus(data as string) })
    return () => { cancelled = true }
  }, [])

  if (status === 'member') {
    return (
      <p className="text-sm mb-4">
        <span className="font-medium">You’re one of the first {FOUNDING_PLACES} people here.</span>{' '}
        <span className="text-muted">You keep {KEEPS} free for life, whatever happens with Plus.</span>
      </p>
    )
  }
  if (status === 'open') {
    return (
      <div className="mt-6 pt-6 border-t" style={{ borderColor: 'var(--border)' }}>
        <p className="font-medium">The first {FOUNDING_PLACES} people keep the practice tools for life.</p>
        <p className="text-muted mt-1 leading-relaxed">
          There are still places. Create an account and confirm your email, and {KEEPS} stay free for you for as long as Lucid runs.
        </p>
        <Link to="/login?mode=signup" className="btn mt-4">Take a place</Link>
      </div>
    )
  }
  return null
}
