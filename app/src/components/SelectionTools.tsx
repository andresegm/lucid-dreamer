import { useEffect, useRef, useState, type RefObject } from 'react'
import { EyeOff, Lock, Scissors, Trash2, Undo2 } from 'lucide-react'
import { createDream, deleteDream, ensureTags, hiddenTextReady, moveHiddenParts, setHiddenParts, updateDreamText } from '@/lib/api'
import { suggestTags } from '@/lib/autotag'
import { fmtDate, titleFromDump } from '@/lib/format'
import {
  concealHidden,
  cutRange,
  hiddenKeys,
  hideRange,
  nextPart,
  omitParts,
  pickParts,
  selectionSpan,
  unhidePart,
  type HiddenParts,
} from '@/lib/hidden'
import { saveNewDream, unqueue } from '@/lib/outbox'
import { usePrivacy } from '@/lib/privacy'
import { announceDreamsChanged, dismissToast, showToast } from '@/lib/toast'
import type { EntryType, Tag } from '@/lib/types'
import { GrowingTextarea } from '@/components/GrowingTextarea'
import { HiddenToggle } from '@/components/HiddenText'
import { Spinner } from '@/components/ui'

/** What the tools read and write: the dream's text and the parts hidden from it that this screen knows. */
export interface TextState {
  text: string
  hidden: HiddenParts
}

type Range = { start: number; end: number }

/** The textarea's selection while it has focus; null when nothing is selected. */
function useTextareaSelection(ref: RefObject<HTMLTextAreaElement>, ready: boolean): Range | null {
  const [sel, setSel] = useState<Range | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!ready || !el) return
    let blurTimer = 0
    const read = () => {
      if (document.activeElement !== el) return
      const start = el.selectionStart, end = el.selectionEnd
      setSel((cur) => (start === end ? null : cur?.start === start && cur.end === end ? cur : { start, end }))
    }
    // A tap on the bar may blur the field first; keep the selection long enough for the tap to land
    const onBlur = () => { blurTimer = window.setTimeout(() => { if (document.activeElement !== el) setSel(null) }, 300) }
    const onFocus = () => window.clearTimeout(blurTimer)
    const events = ['select', 'keyup', 'pointerup', 'touchend', 'input'] as const
    document.addEventListener('selectionchange', read)
    events.forEach((e) => el.addEventListener(e, read))
    el.addEventListener('blur', onBlur)
    el.addEventListener('focus', onFocus)
    return () => {
      window.clearTimeout(blurTimer)
      document.removeEventListener('selectionchange', read)
      events.forEach((e) => el.removeEventListener(e, read))
      el.removeEventListener('blur', onBlur)
      el.removeEventListener('focus', onFocus)
    }
  }, [ref, ready])
  return sel
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e))

const SPAN_PROBLEM = {
  'empty': 'Select some text first.',
  'cuts-marker': 'The selection cuts through a hidden part. Select all of it or none of it.',
} as const

/**
 * "Add to new dream" and "Hide" for the selected text of a dream being written or edited.
 *
 * Add to new dream saves the selection at once as a dream of its own, same date, and takes it out of
 * this one. When editing a saved dream, this dream's shortened text is saved at the same moment, so
 * the text is never in both. Hidden parts inside the selection go with it.
 */
export function useSelectionTools({
  textarea,
  ready,
  get,
  set,
  userId,
  date,
  entryType,
  tags,
  autoTag,
  editId,
  onTextSaved,
  onHidden,
}: {
  textarea: RefObject<HTMLTextAreaElement>
  ready: boolean
  get: () => TextState
  set: (next: TextState) => void
  userId: string
  date: string
  entryType: EntryType
  /** For tagging the new dream with the tags its text names, as Write now does. */
  tags: Tag[]
  autoTag: boolean
  /** The saved dream being edited. */
  editId?: string
  /** Editing: the text that is now saved, after a split or its undo. */
  onTextSaved?: (text: string) => void
  /** A part was just hidden: keep it out of the title and tags too. */
  onHidden?: (body: string, after: TextState) => void
}) {
  const selection = useTextareaSelection(textarea, ready)
  const { withPasscode } = usePrivacy()
  const [busy, setBusy] = useState(false)
  const latest = useRef({ get, set })
  latest.current = { get, set }
  // An Undo only makes sense on this screen; a newer one replaces the last
  const undoToast = useRef<number | null>(null)
  const offerUndo = (text: string, run: () => void | Promise<void>) => {
    if (undoToast.current != null) dismissToast(undoToast.current)
    undoToast.current = showToast(text, { label: 'Undo', run })
  }
  useEffect(() => () => { if (undoToast.current != null) dismissToast(undoToast.current) }, [])

  function placeCaret(at: number) {
    requestAnimationFrame(() => {
      const el = textarea.current
      if (!el) return
      el.focus({ preventScroll: true })
      const pos = Math.min(at, el.value.length)
      el.setSelectionRange(pos, pos)
    })
  }

  async function split() {
    if (!selection || busy) return
    const before = latest.current.get()
    const span = selectionSpan(before.text, selection.start, selection.end)
    if (!span.ok) return void showToast(SPAN_PROBLEM[span.reason])
    const { rest } = cutRange(before.text, span.start, span.end)
    if (!rest.trim()) return void showToast('That’s the whole dream. Select only the part that belongs to another one.')

    setBusy(true)
    const piece = span.text
    const moved = pickParts(before.hidden, span.parts)
    const tagNames = autoTag
      ? suggestTags(concealHidden(piece, ' '), tags.filter((t) => !t.locked), []).filter((s) => s.exists).map((s) => s.name)
      : []
    const input = {
      date,
      title: titleFromDump(concealHidden(piece)),
      description: piece,
      lucidity: 'non-lucid' as const,
      induction_method: null,
      induction_notes: null,
      wbtb: false,
      entry_type: entryType,
      favorite: false,
    }
    try {
      let takeBack: () => Promise<void>
      if (editId) {
        const newId = crypto.randomUUID()
        const tagRows = await ensureTags(tagNames)
        await createDream({ ...input, tagIds: tagRows.map((t) => t.id) }, 'app', newId)
        // Saved parts move with their markers; parts written or changed here go up with them
        await moveHiddenParts(editId, newId, span.parts)
        await setHiddenParts(newId, moved)
        // This dream's text is saved now, so its unsaved hidden parts have to be saved too
        await setHiddenParts(editId, pickParts(before.hidden, hiddenKeys(rest)))
        await updateDreamText(editId, rest.trim())
        takeBack = async () => {
          await moveHiddenParts(newId, editId, span.parts)
          await updateDreamText(editId, before.text.trim())
          await deleteDream(newId)
        }
      } else {
        const res = await saveNewDream(userId, input, tagNames, moved)
        takeBack = async () => {
          if (!(res.queued && unqueue(userId, res.id))) await deleteDream(res.id)
        }
      }
      const after: TextState = { text: rest, hidden: omitParts(before.hidden, span.parts) }
      latest.current.set(after)
      onTextSaved?.(rest)
      placeCaret(span.start)
      announceDreamsChanged()
      offerUndo(`Saved as a new dream for ${fmtDate(date, 'MMM d')}.`, async () => {
        undoToast.current = null
        if (latest.current.get().text !== after.text) return void showToast('Can’t undo: the text changed since.')
        try {
          await takeBack()
          latest.current.set(before)
          onTextSaved?.(before.text)
          announceDreamsChanged()
        } catch (e) {
          showToast(`Couldn’t undo: ${errText(e)}`)
        }
      })
    } catch (e) {
      showToast(`Couldn’t make a new dream: ${errText(e)}`)
    } finally {
      setBusy(false)
    }
  }

  async function hide() {
    if (!selection || busy) return
    const span = selectionSpan(latest.current.get().text, selection.start, selection.end)
    if (!span.ok) return void showToast(SPAN_PROBLEM[span.reason])
    if (span.parts.length) return void showToast('Part of that is already hidden. Select text around it.')
    setBusy(true)
    let ready = false
    try {
      ready = await hiddenTextReady()
    } catch (e) {
      return void showToast(`Couldn’t hide it: ${errText(e)}`)
    } finally {
      setBusy(false)
    }
    if (!ready) return void showToast('Hidden text needs a one-time database update first: run supabase/hidden-text.sql.')

    withPasscode(() => {
      const cur = latest.current.get()
      // The passcode prompt may have taken a while; the text must still be what was selected
      if (cur.text.slice(span.start, span.end) !== span.text) return void showToast('The text changed. Select it again.')
      const part = nextPart(cur.text, cur.hidden)
      const h = hideRange(cur.text, span.start, span.end, part)
      const after: TextState = { text: h.text, hidden: { ...cur.hidden, [part]: h.body } }
      latest.current.set(after)
      onHidden?.(h.body, after)
      placeCaret(h.caret)
      offerUndo('Hidden. It shows again only with your passcode.', () => {
        undoToast.current = null
        const now = latest.current.get()
        if (now.text !== after.text) return void showToast('Can’t undo: the text changed since.')
        latest.current.set({ text: unhidePart(now.text, part, h.body), hidden: omitParts(now.hidden, [part]) })
      })
    })
  }

  const keep = (e: { preventDefault: () => void }) => e.preventDefault() // keep the field focused and the selection alive

  const bar = selection ? (
    <div className="flex items-center gap-2 fade-in">
      <span className="text-xs text-muted mr-auto hidden sm:inline">With the selected text:</span>
      <button type="button" className="btn text-sm" onMouseDown={keep} onClick={() => void split()} disabled={busy}>
        {busy ? <Spinner /> : <Scissors size={15} />} Add to new dream
      </button>
      <button type="button" className="btn text-sm" onMouseDown={keep} onClick={() => void hide()} disabled={busy}>
        <EyeOff size={15} /> Hide
      </button>
    </div>
  ) : null

  return { bar }
}

/**
 * The parts hidden from this dream. While hidden text is shown they can be read, changed, put back
 * into the text, or deleted; otherwise only their number shows.
 */
export function HiddenPartsPanel({
  text,
  local,
  saved,
  onChange,
}: {
  text: string
  /** Parts written or changed on this screen. */
  local: HiddenParts
  /** Parts already saved, while shown (null while hidden or loading). */
  saved: HiddenParts | null
  onChange: (next: TextState) => void
}) {
  const { shown } = usePrivacy()
  const keys = hiddenKeys(text)
  if (!keys.length) return null
  const bodyOf = (k: number): string | undefined => local[k] ?? saved?.[k]

  return (
    <div className="rounded-xl p-3 mt-3 grid gap-2" style={{ background: 'var(--bg-elev-2)', border: '1px solid var(--border)' }}>
      <div className="flex items-center gap-2">
        <Lock size={14} className="text-muted shrink-0" />
        <span className="text-sm font-medium flex-1">{keys.length === 1 ? '1 hidden part' : `${keys.length} hidden parts`}</span>
        <HiddenToggle />
      </div>
      {shown ? (
        keys.map((k) => {
          const body = bodyOf(k)
          return (
            <div key={k} className="grid gap-1.5">
              <div className="flex items-center gap-2 text-xs text-muted">
                <span className="flex-1">⟦hidden {k}⟧</span>
                {body != null && (
                  <button type="button" className="btn btn-ghost text-xs" onClick={() => onChange({ text: unhidePart(text, k, body), hidden: omitParts(local, [k]) })}>
                    <Undo2 size={13} /> Put back
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost text-xs text-danger"
                  onClick={() => onChange({ text: text.split(`⟦hidden ${k}⟧`).join(''), hidden: omitParts(local, [k]) })}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
              {body != null ? (
                <GrowingTextarea value={body} onChange={(v) => onChange({ text, hidden: { ...local, [k]: v } })} minPx={56} maxPx={200} />
              ) : (
                <p className="text-xs text-faint">{saved ? 'This part is missing.' : 'Loading…'}</p>
              )}
            </div>
          )
        })
      ) : (
        <p className="text-xs text-faint">
          Each one shows in the text as ⟦hidden 1⟧, ⟦hidden 2⟧… Show hidden text to read or change them. Deleting a marker deletes its part when you save.
        </p>
      )}
    </div>
  )
}
