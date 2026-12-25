import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Pencil, Share2, Star, StickyNote, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { deleteDream, fetchAllLite, fetchDream, fetchRelatedDreams, restoreDream } from '@/lib/api'
import { offerUndoDelete } from '@/lib/toast'
import { toggleOneFavorite } from '@/lib/favorite'
import type { Dream, Tag } from '@/lib/types'
import { INDUCTION_DESCRIPTIONS, type InductionMethod } from '@/lib/types'
import { excerpt, fmtDate, lucidityClass, lucidityLabel, tagChipStyle, wordCount } from '@/lib/format'
import { EmptyState, ErrorBox, Modal, Skeleton } from '@/components/ui'
import { concealHidden, readableText, type HiddenParts } from '@/lib/hidden'
import { useHiddenParts, usePrivacy } from '@/lib/privacy'
import { DreamText } from '@/components/DreamText'
import { HiddenToggle, useHoldToShow } from '@/components/HiddenText'

/** Hidden parts are copied only while they are shown. */
function dreamShareText(dream: Dream, parts: HiddenParts | null): string {
  const title = dream.title?.trim() || 'Untitled'
  const date = fmtDate(dream.date, 'EEEE, MMMM d, yyyy')
  const lucidity = dream.entry_type === 'note' ? 'Note' : lucidityLabel(dream.lucidity)
  const body = readableText(dream.description, parts).trim()
  return `${title}\nDate: ${date}\nLucidity: ${lucidity}\n\n${body}`
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.left = '-9999px'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}

export function DreamDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const captured = Boolean((location.state as { captured?: boolean } | null)?.captured)
  const [dream, setDream] = useState<Dream | null>(null)
  const [related, setRelated] = useState<{ dream: Dream; shared: Tag[] }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [confirm, setConfirm] = useState(false)
  const [copied, setCopied] = useState(false)
  const [first, setFirst] = useState(false)
  const hiddenParts = useHiddenParts(dream?.id, dream?.description)
  const { shown: hiddenShown } = usePrivacy()
  // Holding the date shows hidden text; the same on every dream, so it says nothing about this one
  const hold = useHoldToShow()

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setLoading(true)
    setError(null)
    setDream(null)
    setRelated([])
    setConfirm(false)
    fetchDream(id)
      .then((d) => {
        if (cancelled) return
        setDream(d)
        setLoading(false)
        // Related dreams are a bonus; the dream itself shouldn't wait on them or fail with them
        if (d?.tags.length) {
          fetchRelatedDreams(d.id, d.tags.map((t) => t.id))
            .then((r) => { if (!cancelled) setRelated(r) })
            .catch(() => {})
        }
      })
      .catch((e) => {
        if (cancelled) return
        setError(e)
        setLoading(false)
      })
    return () => { cancelled = true }
  }, [id])

  useEffect(() => {
    if (!captured) return
    let cancelled = false
    fetchAllLite()
      .then((all) => { if (!cancelled) setFirst(all.filter((d) => d.entry_type === 'dream').length === 1) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [captured, id])

  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(t)
  }, [copied])

  function toggleFav() {
    if (!dream) return
    void toggleOneFavorite(dream, setDream)
  }

  async function share() {
    if (!dream) return
    const ok = await copyText(dreamShareText(dream, hiddenParts))
    if (ok) setCopied(true)
  }

  async function remove() {
    if (!dream) return
    try {
      await deleteDream(dream.id)
      offerUndoDelete(1, () => restoreDream(dream))
      navigate('/dreams', { replace: true })
    } catch (e) {
      setConfirm(false)
      setError(e)
    }
  }

  if (error) return <ErrorBox error={error} />
  if (!loading && !dream)
    return (
      <EmptyState
        title="This dream isn’t here"
        hint="It may have been deleted, or it sits under a locked tag."
        action={<Link to="/dreams" className="btn">All dreams</Link>}
      />
    )
  if (loading || !dream)
    return (
      <div className="max-w-3xl">
        <Skeleton className="h-5 w-24 mb-6" />
        <Skeleton className="h-8 w-2/3 mb-3" />
        <Skeleton className="h-4 w-1/3 mb-8" />
        <Skeleton className="h-64 w-full" />
      </div>
    )

  const isNote = dream.entry_type === 'note'
  return (
    <div className="max-w-3xl min-w-0 fade-in">
      <div className="flex items-center justify-between gap-2 mb-5 min-w-0">
        <button className="btn btn-ghost -ml-2" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}>
          <ArrowLeft size={16} /> Back
        </button>
        <div className="flex items-center gap-1 shrink-0">
          {hiddenShown && <HiddenToggle compact />}
          <button className={clsx('btn btn-icon', dream.favorite && 'text-lucid')} onClick={toggleFav} aria-label="Toggle favorite">
            <Star size={18} className={dream.favorite ? 'fill-current' : ''} />
          </button>
          <button
            type="button"
            className={clsx('btn btn-icon', copied && 'text-lucid')}
            onClick={() => void share()}
            aria-label={copied ? 'Copied' : 'Share dream'}
            title={copied ? 'Copied' : 'Copy dream'}
          >
            {copied ? <Check size={18} /> : <Share2 size={18} />}
          </button>
          <Link to={`/dream/${dream.id}/edit`} className="btn">
            <Pencil size={16} /> Edit
          </Link>
          <button className="btn btn-icon btn-danger" onClick={() => setConfirm(true)} aria-label="Delete">
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      <div className="text-sm text-muted w-fit" {...hold}>{fmtDate(dream.date, 'EEEE, MMMM d, yyyy')}</div>
      <h1 className="text-3xl font-semibold tracking-tight mt-1 leading-tight break-words">{dream.title || 'Untitled'}</h1>

      <div className="flex flex-wrap items-center gap-1.5 mt-3 min-w-0">
        {isNote ? (
          <span className="chip pill-note max-w-full truncate"><StickyNote size={11} className="shrink-0" /> Note</span>
        ) : (
          <span className={clsx('chip max-w-full truncate', lucidityClass(dream.lucidity))}>{lucidityLabel(dream.lucidity)}</span>
        )}
        {dream.induction_method && (
          <span className="chip max-w-full truncate" title={INDUCTION_DESCRIPTIONS[dream.induction_method as InductionMethod] ?? ''}>
            {dream.induction_method}
          </span>
        )}
        {dream.wbtb && dream.induction_method !== 'WBTB' && (
          <span className="chip max-w-full truncate" title={INDUCTION_DESCRIPTIONS.WBTB}>
            + WBTB
          </span>
        )}
        {dream.tags.map((t) => (
          <Link key={t.id} to={`/tag/${t.id}`} className="chip chip-btn max-w-full truncate" style={tagChipStyle(t.color)}>
            {t.name}
          </Link>
        ))}
        <span className="text-xs text-faint sm:ml-auto">{wordCount(readableText(dream.description, hiddenParts))} words</span>
      </div>

      {dream.induction_notes && (
        <div className="card mt-5 text-sm min-w-0 max-w-full overflow-hidden" style={{ borderColor: 'color-mix(in srgb, var(--accent) 35%, transparent)' }}>
          <div className="label">Induction notes</div>
          <div className="text-muted leading-relaxed break-words">{dream.induction_notes}</div>
        </div>
      )}

      <article className="card mt-5 prose-dream min-w-0 max-w-full overflow-hidden" style={{ padding: 'calc(var(--card-pad) * 1.4)' }}>
        <DreamText key={dream.id} dream={dream} parts={hiddenParts} first={first} />
      </article>

      {captured && (
        <div className="card mt-4 flex flex-wrap items-center justify-between gap-3 fade-in min-w-0" style={{ borderColor: 'color-mix(in srgb, var(--accent) 35%, transparent)' }}>
          <div className="min-w-0">
            <div className="font-medium">Saved. Add details while it’s fresh?</div>
            <p className="text-sm text-muted mt-0.5">{dream.lucidity !== 'non-lucid' ? 'How you became lucid, extra tags' : 'Extra tags, notes'}, or leave it as it is.</p>
          </div>
          <Link to={`/dream/${dream.id}/edit`} className="btn btn-primary shrink-0"><Pencil size={16} /> Add details</Link>
        </div>
      )}

      {related.length > 0 && (
        <section className="mt-8 min-w-0">
          <h2 className="font-semibold mb-1">Related dreams</h2>
          <p className="text-xs text-muted mb-3">Same people, places, or themes.</p>
          <div className="grid gap-2 min-w-0">
            {related.map(({ dream: r, shared }) => (
              <Link key={r.id} to={`/dream/${r.id}`} className="card card-hover block min-w-0 max-w-full overflow-hidden">
                <div className="flex items-baseline justify-between gap-3 min-w-0">
                  <div className="font-medium truncate min-w-0">{r.title || 'Untitled'}</div>
                  <div className="text-xs text-faint shrink-0 tabular-nums">{fmtDate(r.date, 'MMM d, yyyy')}</div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5 min-w-0">
                  <span className={clsx('chip max-w-full truncate', lucidityClass(r.lucidity))}>{lucidityLabel(r.lucidity)}</span>
                  {shared.slice(0, 4).map((t) => (
                    <span key={t.id} className="chip chip-active max-w-full truncate" style={tagChipStyle(t.color)}>{t.name}</span>
                  ))}
                  {shared.length > 4 && <span className="chip text-faint">+{shared.length - 4}</span>}
                </div>
                {r.description && <p className="text-sm text-muted mt-1.5 line-clamp-2 break-words">{excerpt(concealHidden(r.description), 160)}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="text-xs text-faint mt-4 flex flex-wrap gap-x-4">
        <span>Added {fmtDate(dream.created_at.slice(0, 10), 'MMM d, yyyy')}</span>
        {dream.updated_at !== dream.created_at && <span>Edited {fmtDate(dream.updated_at.slice(0, 10), 'MMM d, yyyy')}</span>}
        <span>Source: {dream.source}</span>
      </div>

      {confirm && (
        <Modal onClose={() => setConfirm(false)}>
          <div className="font-semibold">Delete this dream?</div>
          <p className="text-sm text-muted mt-1">“{dream.title}” will be removed. You get a few seconds to undo.</p>
          <div className="flex justify-end gap-2 mt-4">
            <button className="btn" onClick={() => setConfirm(false)}>Cancel</button>
            <button className="btn btn-danger" onClick={remove}><Trash2 size={16} /> Delete</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
