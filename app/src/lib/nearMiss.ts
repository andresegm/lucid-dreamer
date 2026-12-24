import { concealHidden } from './hidden'
import { KINDS, RULES, type NearMissKind } from './nearMissRules'

/**
 * Near-misses: moments in a non-lucid dream where something was off, or where you nearly asked the question.
 * These are what MILD rehearses ("next time that happens, I'll know I'm dreaming").
 * Keyword rules only (nearMissRules.ts), so it is a prompt to look, not a verdict.
 */
export interface NearMiss {
  kind: NearMissKind
  label: string
  text: string
}

const MAX_LEN = 200

function clip(sentence: string): string {
  const s = sentence.replace(/\s+/g, ' ').trim()
  return s.length > MAX_LEN ? s.slice(0, MAX_LEN).trimEnd() + '…' : s
}

/** Phones type ’ where the rules have ', and accents are often left out. */
const plain = (s: string) => s.replace(/’/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Where a moment sits in the text it was found in. */
export interface NearMissSpan { kind: NearMissKind; label: string; weight: number; start: number; end: number }

/** Every such sentence with its place in `text`, in reading order. Pass text a reader may see: hidden parts already left out. */
export function nearMissSpans(text: string): NearMissSpan[] {
  const found: NearMissSpan[] = []
  for (const m of text.matchAll(/[^.!?\n]+[.!?]*/g)) {
    const sentence = m[0].trim()
    if (sentence.length < 8) continue
    const tested = plain(sentence)
    const rule = RULES.find((r) => r.pattern.test(tested) && !r.unless?.test(tested))
    if (!rule) continue
    const start = m.index + m[0].indexOf(sentence)
    const { label, weight } = KINDS[rule.kind]
    found.push({ kind: rule.kind, label, weight, start, end: start + sentence.length })
  }
  return found
}

/** The `limit` strongest of a whole dream, strongest first, in reading order among equals. Some kinds count only the first time. */
export function strongest<T extends { kind: NearMissKind; weight: number }>(spans: T[], limit: number): T[] {
  const first = spans.filter((s, i) => !KINDS[s.kind].once || spans.findIndex((x) => x.kind === s.kind) === i)
  return first.sort((a, b) => b.weight - a.weight).slice(0, limit)
}

/** Up to `limit` moments from one dream's text, strongest first, in reading order among equals. */
export function nearMissesIn(text: string, limit = 3): NearMiss[] {
  // A hidden part is never quoted back as a cue
  const seen = concealHidden(text)
  return strongest(nearMissSpans(seen), limit).map(({ kind, label, start, end }) => ({ kind, label, text: clip(seen.slice(start, end)) }))
}

export interface DreamNearMisses<T> { dream: T; moments: NearMiss[] }

/** Non-lucid dreams that have at least one such moment, in the order given. */
export function findNearMisses<T extends { description: string; lucidity: string; entry_type: string }>(
  dreams: T[],
  perDream = 2,
): DreamNearMisses<T>[] {
  const out: DreamNearMisses<T>[] = []
  for (const dream of dreams) {
    if (dream.entry_type !== 'dream' || dream.lucidity !== 'non-lucid') continue
    const moments = nearMissesIn(dream.description, perDream)
    if (moments.length) out.push({ dream, moments })
  }
  return out
}
