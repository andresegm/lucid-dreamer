import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { reportingFetch } from './requestReport'
import { readSavedSession, waitsForSignIn } from './savedSession'
import { sessionStore } from './sessionStore'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configError: string | null = !url
  ? 'VITE_SUPABASE_URL is missing.'
  : !anonKey
    ? 'VITE_SUPABASE_ANON_KEY is missing.'
    : null

const store = sessionStore()
/** The client's own default name, spelled out so the saved sign-in can be read here too */
const storageKey = `sb-${new URL(url ?? 'https://placeholder.supabase.co').hostname.split('.')[0]}-auth-token`
export const savedSession = () => readSavedSession(store.getItem(storageKey))

const send = reportingFetch(anonKey)
let heldBack = false
const fetchData: typeof fetch = (input, init) => {
  const to = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (waitsForSignIn(to, new Headers(init?.headers).get('authorization'), anonKey, store.getItem(storageKey))) {
    heldBack = true
    return Promise.reject(new TypeError('Failed to fetch: the sign-in isn’t renewed yet'))
  }
  return send(input, init)
}
/** Whether requests were held back since the last time this was asked, so pages know to load again */
export function takeHeldBack(): boolean {
  const was = heldBack
  heldBack = false
  return was
}

export const supabase: SupabaseClient = createClient(
  url ?? 'https://placeholder.supabase.co',
  anonKey ?? 'placeholder',
  {
    auth: { storage: store, storageKey, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    global: { fetch: fetchData },
  },
)
