import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { ArrowLeft, Check, Plus, Sparkles, Star } from 'lucide-react'
import clsx from 'clsx'
import { ensureTags, fetchDream, fetchTags, updateDream } from '@/lib/api'
import { isOfflineError, saveNewDream } from '@/lib/outbox'
import { showToast } from '@/lib/toast'
import { INDUCTION_DESCRIPTIONS, INDUCTION_METHODS, LUCIDITY_OPTIONS, type Dream, type EntryType, type Lucidity, type Tag } from '@/lib/types'
import { todayISO, wordCount } from '@/lib/format'
import { appendTranscript } from '@/lib/voice'
import { suggestTags, type Suggestion } from '@/lib/autotag'
import { useSettings } from '@/lib/settings'
import { useAuth } from '@/lib/auth'
import { formDraftOpen, readEditDraft, readFormDraft, writeEditDraft, writeFormDraft, type DreamFormDraft } from '@/lib/drafts'
import { ErrorBox, Field, Segmented, Spinner, Switch, UseToday } from '@/components/ui'
import { TagPicker } from '@/components/TagPicker'
import { EmotionChips } from '@/components/EmotionChips'
import { GrowingTextarea } from '@/components/GrowingTextarea'
import { runSaveShortcut, WriteTray, WRITE_TRAY_RESERVE } from '@/components/WriteTray'

interface FormState {
  date: string
  title: string
  description: string
  lucidity: Lucidity
  induction_method: string
  induction_custom: string
  induction_notes: string
  wbtb: boolean
  entry_type: EntryType
  favorite: boolean
  tags: string[] // names
}

/** WBTB is a toggle paired with a method, not a method of its own. */
const METHOD_CHIPS = INDUCTION_METHODS.filter((m) => m !== 'WBTB')

export function DreamFormPage({ mode }: { mode: 'new' | 'edit' }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const { session } = useAuth()
  const uid = session!.user.id
  const { settings } = useSettings()
  // When editing an existing dream, never add tags silently — only suggest.
  const autoTagMode = settings.autoTag === 'auto' && mode === 'edit' ? 'suggest' : settings.autoTag
  const [allTags, setAllTags] = useState<Tag[]>([])
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [autoAdded, setAutoAdded] = useState<string[]>([])
  const dismissed = useRef(new Set<string>()) // tags the user removed; never re-add them
  const [loading, setLoading] = useState(mode === 'edit')
  const [editBase, setEditBase] = useState<{ id: string; form: FormState } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fieldFocused, setFieldFocused] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const dreamTa = useRef<HTMLTextAreaElement>(null)
  const discarded = useRef(false)

  const [f, setF] = useState<FormState>(() => {
    if (mode === 'new') {
      const d = readFormDraft(session!.user.id)
      if (d && formDraftOpen(d)) return formFromDraft(d)
    }
    return emptyForm()
  })
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => { fetchTags(true).then(setAllTags).catch(() => {}) }, [])
  const pickerTags = useMemo(() => allTags.filter((t) => !t.locked), [allTags])

  useEffect(() => {
    if (mode !== 'edit' || !id) return
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    setEditBase(null)
    fetchDream(id)
      .then((d) => {
        if (cancelled) return
        if (!d) {
          writeEditDraft(uid, id, null)
          return navigate('/dreams', { replace: true })
        }
        const loaded = dreamToForm(d)
        const draft = readEditDraft(uid, id)
        setEditBase({ id, form: loaded })
        setF(draft && formDraftOpen(draft) ? formFromDraft(draft) : loaded)
      })
      .catch((e) => { if (!cancelled) setLoadError(e instanceof Error ? e.message : String(e)) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [mode, id, navigate, uid])

  useEffect(() => {
    if (discarded.current || mode !== 'new') return
    writeFormDraft(uid, formDraftOpen(f) ? f : null)
  }, [f, mode, uid])

  useEffect(() => {
    if (discarded.current || mode !== 'edit' || !id || editBase?.id !== id) return
    const dirty = formSnapshot(f) !== formSnapshot(editBase.form)
    writeEditDraft(uid, id, dirty ? f : null)
  }, [f, editBase, mode, id, uid])

  useEffect(() => {
    if (!loading) titleRef.current?.focus()
  }, [loading])

  useEffect(() => {
    if (f.lucidity === 'non-lucid' && f.induction_method) set('induction_method', '')
  }, [f.lucidity]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (autoTagMode === 'off' || loading) { setSuggestions([]); return }
    const timer = setTimeout(() => {
      const found = suggestTags(`${f.title}\n${f.description}`, allTags, f.tags).filter((s) => !dismissed.current.has(s.name.toLowerCase()))
      if (autoTagMode === 'auto') {
        const apply = found.filter((s) => s.exists).map((s) => s.name)
        if (apply.length) {
          setF((s) => ({ ...s, tags: [...s.tags, ...apply.filter((n) => !s.tags.some((t) => t.toLowerCase() === n.toLowerCase()))] }))
          setAutoAdded((a) => [...a, ...apply.filter((n) => !a.includes(n))])
        }
        setSuggestions(found.filter((s) => !s.exists))
      } else {
        setSuggestions(found)
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [f.title, f.description, f.tags, allTags, autoTagMode, loading])

  function onTagsChange(next: string[]) {
    for (const t of f.tags) if (!next.includes(t)) dismissed.current.add(t.toLowerCase())
    for (const t of next) dismissed.current.delete(t.toLowerCase())
    setAutoAdded((a) => a.filter((n) => next.includes(n)))
    set('tags', next)
  }

  function addSuggestion(name: string) {
    dismissed.current.delete(name.toLowerCase())
    set('tags', [...f.tags, name])
  }

  const words = useMemo(() => wordCount(f.description), [f.description])
  const needsTitle = f.title.trim().length === 0
  const canSave = !needsTitle && !!f.date && !saving
  const saveLabel = needsTitle ? 'Add a title' : mode === 'new' ? 'Save dream' : 'Save changes'

  function focusTitle() {
    const el = titleRef.current
    if (!el) return
    el.focus()
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (needsTitle) {
      focusTitle()
      return
    }
    if (!canSave) return
    setSaving(true)
    setError(null)
    try {
      const induction = f.induction_method === 'other' ? f.induction_custom.trim() || null : f.induction_method || null
      const fields = {
        date: f.date,
        title: f.title.trim(),
        description: f.description.trim(),
        lucidity: f.lucidity,
        induction_method: induction,
        induction_notes: f.induction_notes.trim() || null,
        wbtb: f.entry_type === 'dream' && f.wbtb,
        entry_type: f.entry_type,
        favorite: f.favorite,
      }
      let saved: Dream | null
      if (mode === 'new') {
        const res = await saveNewDream(uid, fields, f.tags)
        saved = res.dream
        if (res.queued) showToast('No connection. Saved on this device; it uploads when you’re back online.')
      } else {
        const tags = await ensureTags(f.tags)
        saved = await updateDream(id!, { ...fields, tagIds: tags.map((t) => t.id) })
      }
      discarded.current = true
      if (mode === 'new') writeFormDraft(uid, null)
      else if (id) writeEditDraft(uid, id, null)
      // A locked tag hides the dream as soon as it's saved; an offline save has no page yet
      navigate(saved ? `/dream/${saved.id}` : '/dreams', { replace: true })
    } catch (err) {
      if (isOfflineError(err)) setError('No connection. Your changes are kept as a draft on this device; save again when you’re back online.')
      else setError(err instanceof Error ? err.message : String((err as { message?: unknown })?.message ?? err))
    } finally {
      setSaving(false)
    }
  }

  function onDreamKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    runSaveShortcut(e, () => void submit())
  }

  const editDirty = mode === 'edit' && !!id && editBase?.id === id && formSnapshot(f) !== formSnapshot(editBase.form)

  function discard() {
    discarded.current = true
    if (mode === 'new') writeFormDraft(uid, null)
    else if (id) writeEditDraft(uid, id, null)
    navigate(-1)
  }

  function dismissKeyboard() {
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    setFieldFocused(false)
  }

  if (loading)
    return (
      <div className="flex items-center gap-2 text-muted"><Spinner /> Loading…</div>
    )
  // Saving from a blank form here would overwrite the real dream
  if (loadError) return <ErrorBox error={loadError} retry={() => window.location.reload()} />

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="max-w-3xl fade-in"
      style={{ paddingBottom: WRITE_TRAY_RESERVE }}
    >
      <div className="flex items-center justify-between gap-2 mb-5">
        <button type="button" className="btn btn-ghost -ml-2" onClick={() => navigate(-1)}>
          <ArrowLeft size={16} /> Back
        </button>
        <div className="flex items-center gap-2">
          <button type="button" className={clsx('btn btn-icon', f.favorite && 'text-lucid')} onClick={() => set('favorite', !f.favorite)} aria-label="Favorite">
            <Star size={18} className={f.favorite ? 'fill-current' : ''} />
          </button>
          <button
            type={needsTitle ? 'button' : 'submit'}
            className="btn btn-primary"
            disabled={!needsTitle && !canSave}
            onClick={needsTitle ? focusTitle : undefined}
            aria-describedby={needsTitle ? 'save-needs-title' : undefined}
          >
            {saving ? <Spinner /> : <Check size={16} />} {saveLabel}
          </button>
        </div>
      </div>

      {needsTitle && (
        <p id="save-needs-title" className="text-xs text-muted -mt-3 mb-5">
          A title is required before you can save.
        </p>
      )}

      <h1 className="text-2xl font-semibold tracking-tight mb-5">{mode === 'new' ? 'New dream' : 'Edit dream'}</h1>

      <div className="grid gap-5">
        <div className="grid sm:grid-cols-[180px_1fr] gap-4">
          <Field label="Date">
            <input
              type="date"
              className="input"
              value={f.date}
              max={todayISO()}
              onChange={(e) => set('date', e.target.value)}
              required
              onFocus={() => setFieldFocused(true)}
              onBlur={() => setFieldFocused(false)}
            />
            <UseToday date={f.date} onClick={() => set('date', todayISO())} className="mt-1.5" />
          </Field>
          <Field label="Title" hint={needsTitle ? 'Required to save this dream.' : undefined}>
            <input
              ref={titleRef}
              className="input text-base"
              style={needsTitle ? { outline: '1.5px solid color-mix(in srgb, var(--accent) 60%, transparent)', outlineOffset: 1 } : undefined}
              placeholder="Give this dream a name…"
              value={f.title}
              onChange={(e) => set('title', e.target.value)}
              required
              aria-invalid={needsTitle}
              aria-describedby={needsTitle ? 'save-needs-title' : undefined}
              onFocus={() => setFieldFocused(true)}
              onBlur={() => setFieldFocused(false)}
            />
          </Field>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Entry type">
            <Segmented value={f.entry_type} onChange={(v) => set('entry_type', v)} options={[{ value: 'dream', label: 'Dream' }, { value: 'note', label: 'Note' }]} />
          </Field>
          {f.entry_type === 'dream' && (
            <Field label="Lucidity">
              <Segmented value={f.lucidity} onChange={(v) => set('lucidity', v)} options={LUCIDITY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} />
            </Field>
          )}
        </div>

        {f.entry_type === 'dream' && (
          <Field label="Wake back to bed" hint="On if you woke and went back to sleep before this dream. Mark it on non-lucid dreams too, so WBTB nights can be compared.">
            <Switch checked={f.wbtb} onChange={(v) => set('wbtb', v)} label="WBTB before this dream" />
          </Field>
        )}

        {f.entry_type === 'dream' && f.lucidity !== 'non-lucid' && (
          <div className="card fade-in" style={{ borderColor: 'color-mix(in srgb, var(--lucid) 35%, transparent)' }}>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="label mb-0">Induction method</span>
              <Link to="/learn#methods" className="text-xs text-muted hover:text-fg shrink-0">What these mean</Link>
            </div>
            <div>
              <div className="flex flex-wrap gap-1.5">
                {METHOD_CHIPS.map((m) => (
                  <button key={m} type="button" className={clsx('chip chip-btn', f.induction_method === m && 'chip-active')} onClick={() => set('induction_method', f.induction_method === m ? '' : m)}>
                    {m}
                  </button>
                ))}
                <button type="button" className={clsx('chip chip-btn', f.induction_method === 'other' && 'chip-active')} onClick={() => set('induction_method', f.induction_method === 'other' ? '' : 'other')}>
                  Other…
                </button>
              </div>
              {f.induction_method === 'other' && (
                <input className="input mt-2" placeholder="Custom method name" value={f.induction_custom} onChange={(e) => set('induction_custom', e.target.value)} />
              )}
              <p className="text-xs text-faint mt-1.5">
                {f.induction_method && f.induction_method !== 'other'
                  ? INDUCTION_DESCRIPTIONS[f.induction_method as keyof typeof INDUCTION_DESCRIPTIONS]
                  : 'How did you become lucid?'}
              </p>
            </div>
            <Field label="Induction notes" className="mt-4">
              <input
                className="input"
                placeholder="e.g. Woke at 4am for 30 min, counted breaths…"
                value={f.induction_notes}
                onChange={(e) => set('induction_notes', e.target.value)}
                onFocus={() => setFieldFocused(true)}
                onBlur={() => setFieldFocused(false)}
              />
            </Field>
          </div>
        )}

        <Field label="Tags" hint="Characters, places, dream signs, themes… Enter to add; new tags are created automatically.">
          <div className="mb-3">
            <EmotionChips
              selected={f.tags}
              onToggle={(name) => {
                const has = f.tags.some((t) => t.toLowerCase() === name)
                if (has) onTagsChange(f.tags.filter((t) => t.toLowerCase() !== name))
                else onTagsChange([...f.tags, name])
              }}
            />
          </div>
          <TagPicker all={pickerTags} selected={f.tags} onChange={onTagsChange} />
          {autoAdded.length > 0 && (
            <div className="flex items-center gap-1.5 mt-2 text-xs text-muted fade-in">
              <Sparkles size={12} className="text-accent shrink-0" />
              <span>Auto-tagged from your text: {autoAdded.join(', ')}. Remove any you don't want.</span>
            </div>
          )}
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mt-2 fade-in">
              <span className="text-xs text-muted mr-0.5 inline-flex items-center gap-1"><Sparkles size={12} className="text-accent" /> Suggested</span>
              {suggestions.map((s) => (
                <button key={s.name} type="button" className="chip chip-btn" onClick={() => addSuggestion(s.name)} title={s.exists ? 'Add tag' : 'Create and add tag'}>
                  {!s.exists && <Plus size={12} className="text-accent" />}
                  {s.name}
                </button>
              ))}
              {suggestions.length > 1 && (
                <button type="button" className="text-xs text-accent hover:underline ml-1" onClick={() => { suggestions.forEach((s) => dismissed.current.delete(s.name.toLowerCase())); set('tags', [...f.tags, ...suggestions.map((s) => s.name)]) }}>
                  Add all
                </button>
              )}
            </div>
          )}
        </Field>

        <Field label={f.entry_type === 'note' ? 'Note' : 'Dream'}>
          <GrowingTextarea
            ref={dreamTa}
            value={f.description}
            onChange={(v) => set('description', v)}
            placeholder="Write everything you remember — scenes, feelings, oddities, what made you realize you were dreaming…"
            onKeyDown={onDreamKey}
            onFocus={() => setFieldFocused(true)}
            onBlur={() => setFieldFocused(false)}
            minPx={180}
            maxPx={360}
          />
          <div className="text-xs text-faint mt-1.5 text-right tabular-nums">{words} words</div>
        </Field>

        {error && <div className="card text-sm text-danger">{error}</div>}
      </div>

      <WriteTray
        onSave={() => void submit()}
        canSave={canSave}
        saving={saving}
        saveLabel={saveLabel}
        onTranscript={(t) => setF((s) => ({ ...s, description: appendTranscript(s.description, t) }))}
        showDone={fieldFocused}
        onDone={dismissKeyboard}
        onDiscard={discard}
        confirmDiscard={mode === 'new' ? formDraftOpen(f) : editDirty}
        discardTitle={mode === 'edit' ? 'Discard changes?' : 'Discard this dream?'}
      />
    </form>
  )
}

function emptyForm(): FormState {
  return {
    date: todayISO(),
    title: '',
    description: '',
    lucidity: 'non-lucid',
    induction_method: '',
    induction_custom: '',
    induction_notes: '',
    wbtb: false,
    entry_type: 'dream',
    favorite: false,
    tags: [],
  }
}

function formSnapshot(f: FormState): string {
  return JSON.stringify({
    date: f.date,
    title: f.title,
    description: f.description,
    lucidity: f.lucidity,
    induction_method: f.induction_method,
    induction_custom: f.induction_custom,
    induction_notes: f.induction_notes,
    wbtb: f.wbtb,
    entry_type: f.entry_type,
    favorite: f.favorite,
    tags: f.tags,
  })
}

function dreamToForm(d: Dream): FormState {
  // A dream saved with WBTB as its method opens with the toggle on and no method picked.
  const oldWbtb = d.induction_method === 'WBTB'
  const method = oldWbtb ? null : d.induction_method
  const std = METHOD_CHIPS.includes(method as never)
  return {
    date: d.date,
    title: d.title,
    description: d.description,
    lucidity: d.lucidity,
    induction_method: method ? (std ? method : 'other') : '',
    induction_custom: method && !std ? method : '',
    induction_notes: d.induction_notes ?? '',
    wbtb: !!d.wbtb || oldWbtb,
    entry_type: d.entry_type,
    favorite: d.favorite,
    tags: d.tags.map((t) => t.name),
  }
}

function formFromDraft(draft: DreamFormDraft): FormState {
  const lucidity: Lucidity = draft.lucidity === 'lucid' || draft.lucidity === 'semi-lucid' || draft.lucidity === 'non-lucid'
    ? draft.lucidity
    : 'non-lucid'
  return {
    date: draft.date || todayISO(),
    title: draft.title ?? '',
    description: draft.description ?? '',
    lucidity,
    induction_method: draft.induction_method ?? '',
    induction_custom: draft.induction_custom ?? '',
    induction_notes: draft.induction_notes ?? '',
    wbtb: !!draft.wbtb,
    entry_type: draft.entry_type === 'note' ? 'note' : 'dream',
    favorite: !!draft.favorite,
    tags: Array.isArray(draft.tags) ? draft.tags.filter((t): t is string => typeof t === 'string') : [],
  }
}
