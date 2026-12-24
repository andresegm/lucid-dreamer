import { supabase } from './supabase'
import { isOfflineError } from './outbox'

const DELETED_KEY = 'ldj.deleted'

/** What this device keeps for an account. Another account's drafts and unsent dreams on the same device stay. */
export function isAccountKey(key: string, userId: string): boolean {
  return (
    (key.startsWith('ldj.') && key.includes(userId)) ||
    ['ldj.settings.v1', 'ldj.stats.prefs', 'ldj.tags.notDuplicates', 'ldj.lastActive', 'ldj.draft.capture', 'ldj.draft.new'].includes(key) ||
    /^sb-.+-auth-token/.test(key)
  )
}

function clearDevice(userId: string) {
  try {
    Object.keys(localStorage).filter((k) => isAccountKey(k, userId)).forEach((k) => localStorage.removeItem(k))
    sessionStorage.setItem(DELETED_KEY, '1')
  } catch { /* private mode */ }
}

/**
 * Deletes the account and everything in it. Signing in again proves it's the owner: the database refuses a session
 * older than a few minutes. Returns what went wrong, or leaves the page when it's done.
 */
export async function deleteAccount(userId: string, email: string, password: string): Promise<string> {
  const offline = 'Couldn’t reach Lucid, so nothing was deleted. Check your connection and try again.'
  const { error: wrong } = await supabase.auth.signInWithPassword({ email, password })
  if (wrong) {
    if (/invalid login credentials/i.test(wrong.message)) return 'That isn’t your account password.'
    return isOfflineError(wrong) || wrong.name === 'AuthRetryableFetchError' ? offline : 'Couldn’t check your password. Wait a minute and try again.'
  }
  const { error } = await supabase.rpc('delete_my_account')
  if (error) return isOfflineError(error) ? 'The connection dropped. Reload the page to see whether your account is still there.' : 'Your account wasn’t deleted. Try again, or use “Send a message” under Help.'
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  clearDevice(userId)
  window.location.replace('/')
  return ''
}

/** Whether this page load is the one right after an account was deleted here */
export const justDeleted = (() => {
  try {
    const was = sessionStorage.getItem(DELETED_KEY) === '1'
    sessionStorage.removeItem(DELETED_KEY)
    return was
  } catch { return false }
})()
