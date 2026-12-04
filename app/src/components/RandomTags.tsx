import { useState } from 'react'
import type { Tag } from '@/lib/types'
import { tagChipStyle } from '@/lib/format'
import { Segmented } from './ui'

/** "flying" / "flying or water" / "flying and water", for labels and empty-result messages. */
export function randomTagLabel(names: string[], mode: 'any' | 'all'): string {
  if (names.length <= 1) return names[0] ?? ''
  const joiner = mode === 'all' ? ' and ' : ' or '
  return `${names.slice(0, -1).join(', ')}${joiner}${names[names.length - 1]}`
}

/** Picks the tags Random dream is limited to. */
export function RandomTags({
  tags,
  selected,
  mode,
  onChange,
}: {
  tags: Tag[]
  selected: string[]
  mode: 'any' | 'all'
  onChange: (patch: { randomTags?: string[]; randomTagMode?: 'any' | 'all' }) => void
}) {
  const [query, setQuery] = useState('')
  const term = query.trim().toLowerCase()
  const chosen = tags.filter((t) => selected.includes(t.id))
  const others = tags
    .filter((t) => !selected.includes(t.id) && (t.dream_count ?? 1) > 0 && (!term || t.name.toLowerCase().includes(term)))
    .sort((a, b) => (b.dream_count ?? 0) - (a.dream_count ?? 0) || a.name.localeCompare(b.name))
    .slice(0, term ? 60 : 24)

  const toggle = (id: string) =>
    onChange({ randomTags: selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id] })

  return (
    <div className="rounded-xl p-3.5 mt-3 grid gap-2.5 fade-in" style={{ background: 'var(--bg-elev-2)', border: '1px solid var(--border)' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          {selected.length > 1 ? 'A dream needs any of these tags, or all of them.' : 'Tap tags to add or remove them.'}
        </p>
        <div className="flex items-center gap-2">
          {selected.length > 1 && (
            <Segmented
              value={mode}
              onChange={(randomTagMode) => onChange({ randomTagMode })}
              options={[{ value: 'any', label: 'Any' }, { value: 'all', label: 'All' }]}
            />
          )}
          {selected.length > 0 && (
            <button type="button" className="btn btn-ghost text-sm" onClick={() => onChange({ randomTags: [] })}>Clear</button>
          )}
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chosen.map((t) => (
            <button key={t.id} type="button" className="chip chip-btn chip-active" onClick={() => toggle(t.id)} aria-pressed="true">
              {t.name}
              {t.dream_count != null && <span className="text-faint">{t.dream_count}</span>}
            </button>
          ))}
        </div>
      )}

      <input className="input" placeholder="Find a tag…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find a tag" />
      <div className="flex flex-wrap gap-1.5 max-h-40 overflow-auto pr-1">
        {others.map((t) => (
          <button key={t.id} type="button" className="chip chip-btn" style={tagChipStyle(t.color)} onClick={() => toggle(t.id)} aria-pressed="false">
            {t.name}
            {t.dream_count != null && <span className="text-faint">{t.dream_count}</span>}
          </button>
        ))}
        {!others.length && <span className="text-xs text-faint">{tags.length ? 'No tags match.' : 'No tags yet.'}</span>}
      </div>
    </div>
  )
}
