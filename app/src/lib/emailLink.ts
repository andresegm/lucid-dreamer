/**
 * Links in Lucid's account emails carry a one-time token (see supabase/emails), so they work in whatever browser
 * they open in. Supabase's default links need the browser that asked for the email, and mail apps often use another.
 */
export type EmailLink =
  | { kind: 'token'; token: string; type: 'email' | 'recovery' }
  /** A default Supabase link: the client signs in by itself, but only in the browser that asked for the email */
  | { kind: 'code' }
  /** Supabase sent the person back with an error, almost always an expired or used link */
  | { kind: 'failed' }

export function readEmailLink(search: string, hash = ''): EmailLink | null {
  const query = new URLSearchParams(search)
  const token = query.get('token_hash')
  const type = query.get('type')
  if (token && (type === 'email' || type === 'recovery')) return { kind: 'token', token, type }
  if (query.has('error_code') || new URLSearchParams(hash.replace(/^#/, '')).has('error_code')) return { kind: 'failed' }
  if (query.has('code')) return { kind: 'code' }
  return null
}

export const LINK_NOTICE = {
  used: 'That link has expired or was already used. If you’ve confirmed your email, sign in. If not, sign up again to get a new link. For a new password, use “Forgot password?”',
  otherBrowser: 'If you were confirming your email, that’s done: sign in below. For a new password, use “Forgot password?” to get a new link.',
  offline: 'Couldn’t reach Lucid to check that link. Check your connection, then open it from the email again.',
}
