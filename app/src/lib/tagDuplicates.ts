import type { Tag } from './types'

export interface DuplicatePair { from: Tag; into: Tag }

/** "False Awakenings" → "false awakening", "beaches" → "beach". Case and a plural ending don't make a new tag. */
function stem(name: string): string {
  const l = name.trim().toLowerCase().replace(/\s+/g, ' ')
  if (l.length > 4 && l.endsWith('ies')) return `${l.slice(0, -3)}y`
  if (l.length > 4 && /(ches|shes|sses|xes|zes)$/.test(l)) return l.slice(0, -2)
  if (l.length > 3 && l.endsWith('s') && !l.endsWith('ss')) return l.slice(0, -1)
  return l
}

/**
 * Tags that look like the same thing spelled two ways. Each pair merges the less used name
 * into the more used one (the shorter on a tie), so the suggestion keeps what you mostly typed.
 */
export function likelyDuplicates(tags: Tag[], dismissed: Set<string> = new Set()): DuplicatePair[] {
  const groups = new Map<string, Tag[]>()
  for (const t of tags) {
    const k = stem(t.name)
    groups.set(k, [...(groups.get(k) ?? []), t])
  }
  const out: DuplicatePair[] = []
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const sorted = [...group].sort((a, b) => (b.dream_count ?? 0) - (a.dream_count ?? 0) || a.name.length - b.name.length || a.name.localeCompare(b.name))
    const into = sorted[0]
    for (const from of sorted.slice(1)) {
      if (!dismissed.has(pairKey(from, into))) out.push({ from, into })
    }
  }
  return out.sort((a, b) => a.into.name.localeCompare(b.into.name))
}

export const pairKey = (a: Tag, b: Tag) => [a.id, b.id].sort().join('|')
