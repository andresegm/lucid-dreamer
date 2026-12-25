import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, ListPlus, Sparkles } from 'lucide-react'
import { fetchTags } from '@/lib/api'
import { saveNewDream } from '@/lib/outbox'
import { showToast } from '@/lib/toast'
import { suggestTags } from '@/lib/autotag'
import { titleFromDump, todayISO, wordCount } from '@/lib/format'
import { EMOTIONS, isEmotion } from '@/lib/emotions'
import { appendTranscript } from '@/lib/voice'
import type { Lucidity, Tag } from '@/lib/types'
import { EmotionChips } from '@/components/EmotionChips'
import { GrowingTextarea } from '@/components/GrowingTextarea'
import { runSaveShortcut, WriteTray, WRITE_TRAY_RESERVE } from '@/components/WriteTray'
import { Segmented, UseToday } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { useDreamDate } from '@/lib/sleepTracker'
import { readCapture, writeCapture, writeFormDraft } from '@/lib/drafts'
import { concealHidden, hiddenKeys, marker, pickParts, toQuiet, toStored, type HiddenParts } from '@/lib/hidden'
import { usePrivacy } from '@/lib/privacy'
import { useHoldToShow } from '@/components/HiddenText'
import { HiddenPartsPanel, useSelectionTools, type TextState } from '@/components/SelectionTools'

export function CapturePage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const uid = session!.user.id
  const [boot] = useState(() => readCapture(uid))
  const dreamDate = useDreamDate()
  const [date, setDate] = useState(() => boot?.date || dreamDate)
  const [text, setText] = useState(() => boot?.text ?? '')
  // Parts hidden while writing; saved with the dream
  const [hidden, setHidden] = useState<HiddenParts>(() => boot?.hidden ?? {})
  const textState = useRef<TextState>({ text, hidden })
  textState.current = { text, hidden }
  const { shown: hiddenShown } = usePrivacy()
  const hold = useHoldToShow()
  // `text` keeps markers as stored; the textarea shows them only while hidden text is shown
  const editorText = (t: string) => (hiddenShown ? t : toQuiet(t))
  const [allTags, setAllTags] = useState<Tag[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emotionOn, setEmotionOn] = useState<Record<string, boolean>>(() => boot?.emotions ?? {})
  const [lucidity, setLucidity] = useState<Lucidity>(() => boot?.lucidity ?? 'non-lucid')
  const [wbtb, setWbtb] = useState(() => boot?.wbtb ?? false)
  const [fieldFocused, setFieldFocused] = useState(false)
  const ta = useRef<HTMLTextAreaElement>(null)
  const discarded = useRef(false)

  useEffect(() => { fetchTags(true).then(setAllTags).catch(() => {}) }, [])
  useEffect(() => {
    if (discarded.current) return
    writeCapture(uid, text.trim() ? { text, date, emotions: emotionOn, lucidity, wbtb, hidden } : null)
  }, [text, date, emotionOn, lucidity, wbtb, hidden, uid])

  // Hidden words don't count, title or tag the dream
  const plain = useMemo(() => concealHidden(text), [text])
  const words = useMemo(() => wordCount(plain), [plain])
  const suggestions = useMemo(() => suggestTags(concealHidden(text), allTags, []), [text, allTags])
  const matches = useMemo(() => suggestions.filter((s) => s.exists), [suggestions])
  const impliedEmotions = useMemo(
    () => new Set(suggestions.filter((s) => isEmotion(s.name)).map((s) => s.name.toLowerCase())),
    [suggestions],
  )
  const activeEmotions = useMemo(
    () => EMOTIONS.filter((e) => (e.name in emotionOn ? emotionOn[e.name] : impliedEmotions.has(e.name))),
    [emotionOn, impliedEmotions],
  )
  const saveNames = useMemo(() => {
    const names = [
      ...matches.filter((s) => !isEmotion(s.name)).map((s) => s.name),
      ...activeEmotions.map((e) => e.name),
    ]
    const seen = new Set<string>()
    return names.filter((n) => {
      const k = n.toLowerCase()
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }, [matches, activeEmotions])
  const canSave = text.trim().length > 0 && !saving

  const setTextState = (next: TextState) => {
    setText(toStored(next.text))
    setHidden(next.hidden)
  }
  const tools = useSelectionTools({
    textarea: ta,
    ready: true,
    get: () => ({ text: editorText(textState.current.text), hidden: textState.current.hidden }),
    set: setTextState,
    userId: uid,
    date,
    entryType: 'dream',
    tags: allTags,
    autoTag: true,
  })

  /** A marker deleted while invisible was deleted by accident: keep its part, at the end. */
  function withLostMarkers(t: string): string {
    if (hiddenShown) return t
    const lost = Object.keys(hidden).map(Number).filter((k) => !hiddenKeys(t).includes(k))
    return lost.length ? t + lost.map(marker).join('') : t
  }

  async function save() {
    if (!canSave) return
    setSaving(true)
    setError(null)
    try {
      const description = withLostMarkers(text.trim())
      const { dream: saved, queued } = await saveNewDream(uid, {
        date,
        title: titleFromDump(plain),
        description,
        lucidity,
        induction_method: null,
        induction_notes: null,
        wbtb,
        entry_type: 'dream',
        favorite: false,
      }, saveNames, pickParts(hidden, hiddenKeys(description)))
      discarded.current = true
      writeCapture(uid, null)
      if (queued) showToast('No connection. Saved on this device; it uploads when you’re back online.')
      if (saved) navigate(`/dream/${saved.id}`, { replace: true, state: { captured: true } })
      else navigate('/dreams', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  function toFullForm() {
    if (text.trim()) {
      writeFormDraft(uid, {
        date,
        title: titleFromDump(plain),
        description: text,
        lucidity,
        induction_method: '',
        induction_custom: '',
        induction_notes: '',
        wbtb,
        entry_type: 'dream',
        favorite: false,
        tags: saveNames,
        hidden,
      })
      writeCapture(uid, null)
    }
    navigate('/new')
  }

  function discard() {
    discarded.current = true
    writeCapture(uid, null)
    navigate(-1)
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    runSaveShortcut(e, () => void save())
  }

  return (
    <div className="max-w-3xl fade-in" style={{ paddingBottom: WRITE_TRAY_RESERVE }}>
      <button type="button" className="btn btn-ghost -ml-2 mb-4" onClick={() => navigate(-1)}>
        <ArrowLeft size={16} /> Back
      </button>

      <h1 className="text-2xl font-semibold tracking-tight w-fit" {...hold}>Write it down</h1>
      <p className="text-sm text-muted mt-1 mb-4">Don’t organize. Just dump everything you remember. Tags can wait.</p>

      <GrowingTextarea
        ref={ta}
        value={editorText(text)}
        onChange={(v) => setText(toStored(v))}
        placeholder="I was in…"
        onKeyDown={onKey}
        onFocus={() => setFieldFocused(true)}
        onBlur={() => setFieldFocused(false)}
        minPx={160}
        maxPx={320}
      />
      <HiddenPartsPanel text={text} local={hidden} saved={null} onChange={setTextState} />

      {/* One tap here, or a lucid morning saved in a hurry is counted as non-lucid everywhere */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 mb-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">Lucid?</span>
          <Segmented<Lucidity>
            value={lucidity}
            onChange={setLucidity}
            options={[{ value: 'non-lucid', label: 'No' }, { value: 'semi-lucid', label: 'A bit' }, { value: 'lucid', label: 'Yes' }]}
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted cursor-pointer select-none">
          <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={wbtb} onChange={(e) => setWbtb(e.target.checked)} />
          After WBTB
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <label className="flex items-center gap-2 text-sm text-muted">
          Date
          <input type="date" className="input py-1.5 w-auto" value={date} max={dreamDate > todayISO() ? dreamDate : todayISO()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <UseToday date={date} onClick={() => setDate(todayISO())} />
        <span className="ml-auto text-xs text-faint tabular-nums">{words} words</span>
      </div>

      <div className="mb-3">
        <EmotionChips
          selected={activeEmotions.map((e) => e.name)}
          onToggle={(name) => setEmotionOn((o) => ({ ...o, [name]: !activeEmotions.some((e) => e.name === name) }))}
        />
      </div>

      {saveNames.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3 text-xs text-muted fade-in">
          <Sparkles size={12} className="text-accent shrink-0" />
          <span>Will tag:</span>
          {saveNames.map((name) => (
            <span key={name} className="chip chip-active">{name}</span>
          ))}
        </div>
      )}

      {error && <div className="card text-sm text-danger mt-3">{error}</div>}

      <button type="button" className="card card-hover w-full text-left flex items-center gap-3 mt-3" style={{ padding: '.75rem 1rem' }} onClick={toFullForm}>
        <ListPlus size={18} className="text-accent shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Add more details</span>
          <span className="block text-xs text-muted mt-0.5">
            Title, your own tags, how you became lucid.{text.trim() ? ' What you wrote comes with you.' : ''}
          </span>
        </span>
        <ChevronRight size={16} className="text-faint shrink-0" aria-hidden />
      </button>

      <WriteTray
        onSave={() => void save()}
        canSave={canSave}
        saving={saving}
        saveLabel="Save"
        onTranscript={(t) => setText((prev) => appendTranscript(prev, t))}
        showDone={fieldFocused}
        onDone={() => { ta.current?.blur(); setFieldFocused(false) }}
        onDiscard={discard}
        confirmDiscard={text.trim().length > 0}
        extra={tools.bar}
      />
    </div>
  )
}
