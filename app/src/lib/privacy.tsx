import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { fetchHiddenParts } from './api'
import { useAuth } from './auth'
import { hasHidden, type HiddenParts } from './hidden'
import { useSettings } from './settings'
import { onDreamsChanged, showToast } from './toast'
import { Modal } from '@/components/ui'
import { PasscodeForm } from '@/components/Passcode'

type Prompt = { kind: 'show' } | { kind: 'first-hide'; then: () => void }

interface PrivacyCtx {
  /** Hidden text is shown, in every dream, until hidden again (or the app reloads, or you sign out). */
  shown: boolean
  /** One tap: asks for the passcode, then shows every hidden part. */
  show: () => void
  /** One tap: hides them all again. */
  hide: () => void
  /** Before the first part is hidden: makes sure a passcode exists, so hiding means something. */
  withPasscode: (then: () => void) => void
  /** Loaded parts by dream id; `undefined` until loaded. */
  parts: ReadonlyMap<string, HiddenParts>
  load: (dreamId: string) => void
  /** Drop a dream's loaded parts after they changed. */
  forget: (dreamId: string) => void
}

const Ctx = createContext<PrivacyCtx | null>(null)

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { settings } = useSettings()
  const hasPin = !!settings.tagPinHash && !!settings.tagPinSalt
  const [shown, setShown] = useState(false)
  const [prompt, setPrompt] = useState<Prompt | null>(null)
  const [parts, setParts] = useState<ReadonlyMap<string, HiddenParts>>(new Map())
  const queued = useRef(new Set<string>())
  const asked = useRef(new Set<string>())
  const timer = useRef<number | null>(null)
  const gen = useRef(0)

  const clear = useCallback(() => {
    gen.current++
    queued.current.clear()
    asked.current.clear()
    setParts(new Map())
  }, [])

  const hide = useCallback(() => {
    setShown(false)
    clear()
  }, [clear])

  // Another account on this device starts hidden
  const uid = session?.user.id ?? null
  useEffect(() => { hide() }, [uid, hide])
  // Text may have moved between dreams (split, undo, an offline save uploading)
  useEffect(() => onDreamsChanged(clear), [clear])

  const flush = useCallback(() => {
    timer.current = null
    const ids = [...queued.current]
    queued.current.clear()
    if (!ids.length) return
    const mine = gen.current
    fetchHiddenParts(ids)
      .then((found) => {
        if (mine !== gen.current) return
        setParts((cur) => {
          const next = new Map(cur)
          for (const id of ids) next.set(id, found.get(id) ?? {})
          return next
        })
      })
      .catch((e) => {
        for (const id of ids) asked.current.delete(id)
        showToast(`Couldn’t load hidden text: ${e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e)}`)
      })
  }, [])

  // Cards ask one by one; one request serves a whole page of them
  const load = useCallback((dreamId: string) => {
    if (asked.current.has(dreamId)) return
    asked.current.add(dreamId)
    queued.current.add(dreamId)
    if (timer.current == null) timer.current = window.setTimeout(flush, 0)
  }, [flush])

  const forget = useCallback((dreamId: string) => {
    asked.current.delete(dreamId)
    setParts((cur) => {
      if (!cur.has(dreamId)) return cur
      const next = new Map(cur)
      next.delete(dreamId)
      return next
    })
  }, [])

  const show = useCallback(() => setPrompt({ kind: 'show' }), [])

  const withPasscode = useCallback((then: () => void) => {
    if (hasPin) then()
    else setPrompt({ kind: 'first-hide', then })
  }, [hasPin])

  const done = () => {
    const p = prompt
    setPrompt(null)
    if (p?.kind === 'show') setShown(true)
    else p?.then()
  }

  const value = useMemo<PrivacyCtx>(
    () => ({ shown, show, hide, withPasscode, parts, load, forget }),
    [shown, show, hide, withPasscode, parts, load, forget],
  )

  return (
    <Ctx.Provider value={value}>
      {children}
      {prompt && (
        <Modal onClose={() => setPrompt(null)}>
          <PasscodeForm
            mode={prompt.kind === 'show' ? 'enter' : 'set'}
            title={prompt.kind === 'show' ? 'Show hidden text' : 'Choose a passcode first'}
            hint={prompt.kind === 'show'
              ? (hasPin ? 'Hidden parts of every dream show until you hide them again.' : 'Hidden text needs a passcode. Choose one; it is asked for every time hidden text is shown.')
              : 'Hidden text only shows again with this passcode.'}
            onDone={done}
            onCancel={() => setPrompt(null)}
          />
        </Modal>
      )}
    </Ctx.Provider>
  )
}

export function usePrivacy(): PrivacyCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('usePrivacy must be used within PrivacyProvider')
  return ctx
}

/**
 * A dream's hidden parts while hidden text is shown and the text has any; null otherwise
 * (and until they arrive), so callers fall back to "[hidden]".
 */
export function useHiddenParts(dreamId: string | null | undefined, text: string | null | undefined): HiddenParts | null {
  const { shown, parts, load } = usePrivacy()
  const need = shown && !!dreamId && hasHidden(text)
  const have = need && parts.has(dreamId!)
  // Again after they were dropped (saved, split, undone); `load` asks once per dream until then
  useEffect(() => { if (need && !have) load(dreamId!) }, [need, have, dreamId, load])
  return need ? parts.get(dreamId!) ?? null : null
}
