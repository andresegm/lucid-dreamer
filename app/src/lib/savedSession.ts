import type { Session } from '@supabase/supabase-js'

/**
 * The sign-in as saved on the device, even when it is past its hour and has to be renewed. Without a connection it
 * can't be renewed, and the client then reports nobody signed in, though the person never signed out. A renewal the
 * server refuses removes it.
 */
export function readSavedSession(raw: string | null): Session | null {
  if (!raw) return null
  try {
    const s = JSON.parse(raw) as Partial<Session> | null
    return s && s.access_token && s.refresh_token && s.user?.id ? (s as Session) : null
  } catch { return null }
}

const DATA = /\/rest\/v1\//

/**
 * A data request about to go out as a visitor although someone is signed in: the sign-in couldn't be renewed yet.
 * The server would refuse it, so it counts as no connection: new dreams wait on the device.
 */
export function waitsForSignIn(url: string, authorization: string | null, anonKey: string | undefined, raw: string | null): boolean {
  return DATA.test(url) && (!authorization || authorization === `Bearer ${anonKey}`) && readSavedSession(raw) !== null
}
