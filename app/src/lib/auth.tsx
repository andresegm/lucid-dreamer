import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { authMessage } from './authMessage'
import { savedSession, supabase, takeHeldBack } from './supabase'
import { announceDreamsChanged } from './toast'
import { LINK_NOTICE, readEmailLink } from './emailLink'
import { useSettings } from './settings'

const redirectTo = () => `${window.location.origin}/`

const cleanUrl = () => window.history.replaceState(window.history.state, '', window.location.pathname)

const emailLink = readEmailLink(window.location.search, window.location.hash)
// Straight away, so a one-time token never reaches the browser history or the page-view counts.
// A default link's code stays: the client still has to read it.
if (emailLink && emailLink.kind !== 'code') cleanUrl()

/** Renewing an old sign-in takes a connection, and the client keeps trying for half a minute */
const RENEW_MS = 4000

/** Who is signed in. When that can't be renewed now, the saved sign-in: the journal still opens for writing. */
async function currentSession(): Promise<Session | null> {
  const live = supabase.auth.getSession().then(({ data }) => data.session)
  const saved = savedSession()
  if (!saved || (saved.expires_at ?? Infinity) * 1000 > Date.now()) return (await live) ?? savedSession()
  const late = new Promise<null>((done) => { window.setTimeout(() => done(null), navigator.onLine ? RENEW_MS : 0) })
  return (await Promise.race([live, late])) ?? savedSession()
}

async function openSession(): Promise<{ session: Session | null; notice: string | null }> {
  let notice: string | null = null
  if (emailLink?.kind === 'token') {
    const { error } = await supabase.auth.verifyOtp({ token_hash: emailLink.token, type: emailLink.type })
    if (error) notice = error.name === 'AuthRetryableFetchError' ? LINK_NOTICE.offline : LINK_NOTICE.used
  } else if (emailLink?.kind === 'failed') {
    notice = LINK_NOTICE.used
  }
  const session = await currentSession()
  if (emailLink?.kind === 'code' && !session) {
    cleanUrl()
    notice = LINK_NOTICE.otherBrowser
  }
  return { session, notice: session ? null : notice }
}
/** Once per page load: a link's token only works once */
let opening: ReturnType<typeof openSession> | null = null

/** Last time the journal was used, so auto-lock still applies after the tab was closed or the phone slept. */
const ACTIVE_KEY = 'ldj.lastActive'
function readActive(): number {
  try { return Number(localStorage.getItem(ACTIVE_KEY)) || 0 } catch { return 0 }
}
function writeActive(at: number | null) {
  try {
    if (at == null) localStorage.removeItem(ACTIVE_KEY)
    else localStorage.setItem(ACTIVE_KEY, String(at))
  } catch { /* private mode */ }
}

interface AuthCtx {
  session: Session | null
  loading: boolean
  recovery: boolean
  email: string | null
  /** Why a link from an email didn't sign the person in */
  linkNotice: string | null
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (email: string, password: string) => Promise<'check-email' | string | null>
  signOut: () => Promise<void>
  requestReset: (email: string) => Promise<string | null>
  updatePassword: (password: string) => Promise<string | null>
  resendSignup: (email: string) => Promise<string | null>
  clearRecovery: () => void
  clearLinkNotice: () => void
}

const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [recovery, setRecovery] = useState(false)
  const [linkNotice, setLinkNotice] = useState<string | null>(null)
  const { settings } = useSettings()

  useEffect(() => {
    // Listen first: opening a password link fires PASSWORD_RECOVERY
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      // Without a connection the client starts with nobody signed in; only a sign-out ends the session
      if (s || event === 'SIGNED_OUT') setSession(s)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'TOKEN_REFRESHED' && takeHeldBack()) announceDreamsChanged()
    })
    opening ??= openSession()
    void opening.then(({ session: s, notice }) => {
      setSession(s)
      setLinkNotice(notice)
      setLoading(false)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const signedIn = !!session
  useEffect(() => {
    if (loading) return
    if (!signedIn || settings.lockTimeoutMin <= 0 || recovery) {
      writeActive(null)
      return
    }
    const limit = settings.lockTimeoutMin * 60_000
    const lock = () => {
      writeActive(null)
      void supabase.auth.signOut()
    }
    const expired = () => {
      const last = readActive()
      return last > 0 && Date.now() - last > limit
    }
    if (expired()) {
      lock()
      return
    }
    let t: number
    let stamped = 0
    const reset = () => {
      window.clearTimeout(t)
      t = window.setTimeout(lock, limit)
      const now = Date.now()
      if (now - stamped > 5000) {
        stamped = now
        writeActive(now)
      }
    }
    // Timers don't run while the phone sleeps, so check the clock on the way back
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (expired()) lock()
      else reset()
    }
    const evs = ['mousemove', 'keydown', 'touchstart', 'click', 'scroll']
    evs.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    document.addEventListener('visibilitychange', onVisible)
    reset()
    return () => {
      window.clearTimeout(t)
      evs.forEach((e) => window.removeEventListener(e, reset))
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [loading, signedIn, settings.lockTimeoutMin, recovery])

  const value = useMemo<AuthCtx>(
    () => ({
      session,
      loading,
      recovery,
      email: session?.user.email ?? null,
      linkNotice,
      signIn: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        return error ? authMessage(error) : null
      },
      signUp: async (email, password) => {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirectTo() },
        })
        if (error) return authMessage(error, true)
        if (data.user && !data.session) return 'check-email'
        return null
      },
      signOut: async () => {
        setRecovery(false)
        await supabase.auth.signOut()
      },
      requestReset: async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectTo() })
        return error ? authMessage(error, true) : null
      },
      updatePassword: async (password) => {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) return authMessage(error)
        setRecovery(false)
        return null
      },
      resendSignup: async (email) => {
        const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: redirectTo() } })
        return error ? authMessage(error, true) : null
      },
      clearRecovery: () => setRecovery(false),
      clearLinkNotice: () => setLinkNotice(null),
    }),
    [session, loading, recovery, linkNotice],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
