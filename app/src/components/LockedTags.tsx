import { useEffect, useState } from 'react'
import { KeyRound, Lock, LockOpen } from 'lucide-react'
import clsx from 'clsx'
import { fetchTags, setTagLocked } from '@/lib/api'
import { useSettings } from '@/lib/settings'
import type { Tag } from '@/lib/types'
import { Spinner } from '@/components/ui'
import { PasscodeForm, usePasscode } from '@/components/Passcode'

type Panel = null | 'enter' | 'set'

/**
 * Lock and unlock tags. With a passcode set, locked tags stay unnamed and can't be unlocked
 * until it is entered; locking more tags never needs it.
 */
export function LockedTags() {
  const { update } = useSettings()
  const { hasPin } = usePasscode()
  const [tags, setTags] = useState<Tag[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false) // passcode entered on this visit
  const [panel, setPanel] = useState<Panel>(null)
  const canManage = !hasPin || open

  useEffect(() => { fetchTags(true).then(setTags).catch((e) => setError(String(e))) }, [])

  const show = (next: Panel) => setPanel(next)

  async function toggle(t: Tag) {
    if (t.locked && !canManage) return show('enter')
    const locked = !t.locked
    setError(null)
    setTags((cur) => cur?.map((x) => (x.id === t.id ? { ...x, locked } : x)) ?? null)
    try {
      await setTagLocked(t.id, locked)
    } catch (e) {
      setError(e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e))
      setTags((cur) => cur?.map((x) => (x.id === t.id ? { ...x, locked: !locked } : x)) ?? null)
    }
  }

  function removePin() {
    update({ tagPinSalt: null, tagPinHash: null })
    show(null)
  }

  if (!tags) return error ? <p className="text-sm text-danger">{error}</p> : <Spinner />

  const term = q.trim().toLowerCase()
  const lockedCount = tags.filter((t) => t.locked).length
  // Without the passcode, locked tags stay out of the list entirely: their names are private too
  const list = tags
    .filter((t) => (canManage || !t.locked) && (!term || t.name.toLowerCase().includes(term)))
    .sort((a, b) => Number(!!b.locked) - Number(!!a.locked) || a.name.localeCompare(b.name))

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <p className="text-xs text-muted flex-1 min-w-[12rem]">
          {lockedCount ? `${lockedCount} locked. ` : ''}
          {canManage ? 'Tap a tag to lock or unlock it.' : 'Tap a tag to lock it. Unlocking needs your passcode.'}
        </p>
        {!canManage && lockedCount > 0 && (
          <button type="button" className="btn" onClick={() => show('enter')}><KeyRound size={14} /> Show locked</button>
        )}
        {canManage && (
          <button type="button" className="btn" onClick={() => show('set')}>
            <KeyRound size={14} /> {hasPin ? 'Change passcode' : 'Add a passcode'}
          </button>
        )}
        {canManage && hasPin && <button type="button" className="btn btn-ghost" onClick={removePin}>Remove passcode</button>}
      </div>

      {panel && (
        <div className="rounded-xl p-3 mb-3 fade-in" style={{ background: 'var(--bg-elev-2)', border: '1px solid var(--border)' }}>
          <PasscodeForm key={panel} mode={panel} onDone={() => { setOpen(true); show(null) }} onCancel={() => show(null)} />
        </div>
      )}

      {tags.length === 0 ? (
        <p className="text-sm text-muted">No tags yet.</p>
      ) : (
        <>
          {tags.length > 12 && <input className="input mb-3" placeholder="Find a tag…" value={q} onChange={(e) => setQ(e.target.value)} />}
          <div className="flex flex-wrap gap-1.5 max-h-64 overflow-auto">
            {list.map((t) => (
              <button key={t.id} type="button" className={clsx('chip chip-btn', t.locked && 'chip-active')} aria-pressed={!!t.locked} onClick={() => void toggle(t)}>
                {t.locked ? <Lock size={12} /> : <LockOpen size={12} className="text-faint" />}
                {t.name}
              </button>
            ))}
          </div>
        </>
      )}
      {error && <p className="text-sm text-danger mt-2">{error}</p>}
    </>
  )
}
