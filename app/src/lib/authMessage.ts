/** Sign-in and sign-up errors in plain words. `sendsEmail`: the step fails when its email can't be sent. */
export function authMessage(error: { message: string; status?: number }, sendsEmail = false): string {
  const m = error.message
  // The library drops the reason for these: a server fault arrives as "{}"
  if (error.status === 0) return 'Can’t reach Lucid. Check your connection and try again.'
  if (error.status && error.status >= 500) {
    return sendsEmail
      ? 'We couldn’t send your email. Check the address for typos, or try again in a few minutes.'
      : 'Something went wrong on our side. Try again in a few minutes.'
  }
  if (/invalid login credentials/i.test(m)) return 'Wrong email or password.'
  if (/email not confirmed/i.test(m)) return 'Confirm your email first — check your inbox for the link.'
  if (/user already registered/i.test(m)) return 'That email already has an account. Sign in instead.'
  if (/password/i.test(m) && /least|characters|weak/i.test(m)) return 'Password must be at least 6 characters.'
  if (/rate limit/i.test(m)) return 'Too many tries. Wait a minute and try again.'
  return m
}
