import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { Dream } from '@/lib/types'
import { concealHidden, type HiddenParts } from '@/lib/hidden'
import { nearMissSpans, strongest } from '@/lib/nearMiss'
import { HiddenText } from '@/components/HiddenText'

/** More than this and a long dream is mostly underlining. */
const MAX_MOMENTS = 5

const paragraphsOf = (text: string) => text.split(/\n{2,}/).filter((p) => p.trim())

/**
 * A dream's text. In a non-lucid dream, the moments you could have noticed can be underlined; off until asked
 * for, so a dream opens as it was written. While hidden parts are shown, the text is shown as it is instead.
 */
export function DreamText({ dream, parts, first = false }: { dream: Dream; parts: HiddenParts | null; /** Someone's first dream opens with its moments marked, to show what Lucid looks for */ first?: boolean }) {
  const [marked, setMarked] = useState(false)
  useEffect(() => { if (first) setMarked(true) }, [first])
  // Hidden parts are simply not there unless shown
  const paragraphs = useMemo(() => paragraphsOf(parts ? dream.description : concealHidden(dream.description)), [dream.description, parts])
  const moments = useMemo(() => {
    if (parts || dream.entry_type !== 'dream' || dream.lucidity !== 'non-lucid') return []
    return strongest(paragraphs.flatMap((p, at) => nearMissSpans(p).map((s) => ({ ...s, at }))), MAX_MOMENTS)
  }, [paragraphs, parts, dream.entry_type, dream.lucidity])

  if (!paragraphs.length) return <p className="text-faint italic">No description.</p>

  function underlined(p: string, at: number): ReactNode {
    const out: ReactNode[] = []
    let last = 0
    for (const m of moments.filter((x) => x.at === at).sort((a, b) => a.start - b.start)) {
      out.push(p.slice(last, m.start), <mark key={m.start} className="tell" title={m.label}>{p.slice(m.start, m.end)}</mark>)
      last = m.end
    }
    out.push(p.slice(last))
    return out
  }

  return (
    <>
      {paragraphs.map((p, i) => <p key={i}>{parts ? <HiddenText text={p} parts={parts} /> : marked ? underlined(p, i) : p}</p>)}
      {moments.length > 0 && (
        <div className="mt-5 pt-3 border-t text-sm whitespace-normal" style={{ borderColor: 'var(--border)' }}>
          <button type="button" className="btn btn-ghost -ml-3" aria-pressed={marked} onClick={() => setMarked((v) => !v)}>
            {marked ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
            {moments.length} {moments.length === 1 ? 'chance' : 'chances'} to notice
          </button>
          {marked && <p className="text-xs text-muted mt-1 leading-relaxed fade-in">{first ? 'Moments like these could have told you it was a dream. Noticing them is how you become lucid. Lucid finds them by keywords, so read them as prompts.' : 'Where something was off, or you nearly asked. Found by keywords, so read them as prompts.'}</p>}
        </div>
      )}
    </>
  )
}
