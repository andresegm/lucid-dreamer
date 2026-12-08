/**
 * Hidden text. A hidden part of a dream is cut out of the dream's text and kept apart (table
 * `dream_hidden`); a marker, ⟦hidden 1⟧, stays where it was. Anything that reads the dream sees the
 * marker only, unless hidden text is shown with the passcode.
 */

/** Part number → the hidden text. */
export type HiddenParts = Record<string, string>

const MARKER = /⟦hidden (\d+)⟧/g
const LABEL = '[hidden]'

export const marker = (part: number) => `⟦hidden ${part}⟧`

export function hasHidden(text: string | null | undefined): boolean {
  return !!text && text.includes('⟦hidden ')
}

/** Part numbers in the order they appear, once each. */
export function hiddenKeys(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(MARKER)) {
    const n = Number(m[1])
    if (!out.includes(n)) out.push(n)
  }
  return out
}

/** The text with every hidden part shown as "[hidden]": for previews, sharing, export, title and word counts. */
export function concealHidden(text: string, label = LABEL): string {
  return hasHidden(text) ? text.replace(MARKER, label) : text
}

/** The text with the hidden parts put back. A part that can't be found reads "[hidden]". */
export function revealHidden(text: string, parts: HiddenParts | null | undefined): string {
  if (!hasHidden(text)) return text
  return text.replace(MARKER, (_m, n: string) => parts?.[n] ?? LABEL)
}

/** Shown, when there are parts to show; "[hidden]" otherwise. */
export function readableText(text: string, parts: HiddenParts | null | undefined): string {
  return parts ? revealHidden(text, parts) : concealHidden(text)
}

export type Segment = { text: string; part?: undefined } | { part: number; text?: undefined }

/** Plain runs and markers, for drawing a hidden part as a chip. */
export function hiddenSegments(text: string): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of text.matchAll(MARKER)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push({ part: Number(m[1]) })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

/** A number no marker or known part uses yet. */
export function nextPart(text: string, ...known: (HiddenParts | null | undefined)[]): number {
  let max = 0
  for (const n of hiddenKeys(text)) max = Math.max(max, n)
  for (const parts of known) for (const k of Object.keys(parts ?? {})) max = Math.max(max, Number(k) || 0)
  return max + 1
}

export function pickParts(parts: HiddenParts | null | undefined, keys: number[]): HiddenParts {
  const out: HiddenParts = {}
  for (const k of keys) if (parts?.[k] != null) out[k] = parts[k]
  return out
}

export function omitParts(parts: HiddenParts, keys: number[]): HiddenParts {
  const out = { ...parts }
  for (const k of keys) delete out[k]
  return out
}

export type Span =
  | { ok: true; start: number; end: number; text: string; parts: number[] }
  | { ok: false; reason: 'empty' | 'cuts-marker' }

/**
 * The selection, without the spaces around it. A selection that cuts through a marker can't be
 * used: half a marker would leave the hidden part with nothing pointing at it.
 */
export function selectionSpan(text: string, start: number, end: number): Span {
  let s = Math.max(0, Math.min(start, end))
  let e = Math.min(text.length, Math.max(start, end))
  while (s < e && /\s/.test(text[s])) s++
  while (e > s && /\s/.test(text[e - 1])) e--
  if (s >= e) return { ok: false, reason: 'empty' }
  const parts: number[] = []
  for (const m of text.matchAll(MARKER)) {
    const ms = m.index, me = m.index + m[0].length
    if ((s > ms && s < me) || (e > ms && e < me)) return { ok: false, reason: 'cuts-marker' }
    if (ms >= s && me <= e) parts.push(Number(m[1]))
  }
  return { ok: true, start: s, end: e, text: text.slice(s, e), parts }
}

/** Swap `start..end` for the marker of `part`. */
export function hideRange(text: string, start: number, end: number, part: number): { text: string; body: string; caret: number } {
  const m = marker(part)
  return { text: text.slice(0, start) + m + text.slice(end), body: text.slice(start, end), caret: start + m.length }
}

/** Put a hidden part back as plain text. */
export function unhidePart(text: string, part: number, body: string): string {
  return text.split(marker(part)).join(body)
}

/** Take `start..end` out of the text and close the gap: a space inside a line, at most one blank line between paragraphs. */
export function cutRange(text: string, start: number, end: number): { rest: string; piece: string } {
  const piece = text.slice(start, end).trim()
  let before = text.slice(0, start).replace(/[ \t]+$/, '')
  let after = text.slice(end).replace(/^[ \t]+/, '')
  const breaks = (before.match(/\n*$/)?.[0].length ?? 0) + (after.match(/^\n*/)?.[0].length ?? 0)
  before = before.replace(/\s+$/, '')
  after = after.replace(/^\s+/, '')
  const join = before && after ? (breaks ? '\n'.repeat(Math.min(2, breaks)) : ' ') : ''
  return { rest: before + join + after, piece }
}
