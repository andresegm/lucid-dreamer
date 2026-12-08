/**
 * Hidden text. A hidden part of a dream is cut out of the dream's text and kept apart (table
 * `dream_hidden`); a marker, ⟦hidden 1⟧, stays where it was. Until hidden text is shown with the
 * passcode, the part is simply left out and the text closes over the gap, so nothing on screen (or in
 * a copy, an export, a preview) tells a reader that anything is missing.
 *
 * Two spellings of a marker:
 *  - stored: ⟦hidden N⟧, in the database, drafts, and on screen while hidden text is shown;
 *  - quiet: one invisible character (a variation selector, VS17 + N - 1), in the editor while it isn't.
 */

/** Part number → the hidden text. */
export type HiddenParts = Record<string, string>

const QUIET_BASE = 0xe0100
const QUIET_MAX = 240
const ANY = /⟦hidden (\d+)⟧|([\u{E0100}-\u{E01EF}])/gu
const QUIET = /[\u{E0100}-\u{E01EF}]/gu
const STORED = /⟦hidden (\d+)⟧/g

export const marker = (part: number) => `⟦hidden ${part}⟧`
const quietMarker = (part: number) => String.fromCodePoint(QUIET_BASE + part - 1)

const partOf = (m: RegExpMatchArray) => (m[1] ? Number(m[1]) : m[2].codePointAt(0)! - QUIET_BASE + 1)

export function hasHidden(text: string | null | undefined): boolean {
  if (!text) return false
  QUIET.lastIndex = 0
  return text.includes('⟦hidden ') || QUIET.test(text)
}

/** Stored spelling, for saving. */
export function toStored(text: string): string {
  return text.replace(QUIET, (c) => marker(c.codePointAt(0)! - QUIET_BASE + 1))
}

/** Invisible spelling, for the editor while hidden text isn't shown. */
export function toQuiet(text: string): string {
  return text.includes('⟦hidden ') ? text.replace(STORED, (m, n: string) => (Number(n) <= QUIET_MAX ? quietMarker(Number(n)) : m)) : text
}

/** Part numbers in the order they appear, once each. */
export function hiddenKeys(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(ANY)) {
    const n = partOf(m)
    if (!out.includes(n)) out.push(n)
  }
  return out
}

export type Segment = { text: string; part?: undefined } | { part: number; text?: undefined }

/** Plain runs and markers. */
export function hiddenSegments(text: string): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of text.matchAll(ANY)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push({ part: partOf(m) })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

const CLOSING = /^[,.;:!?…)\]}]/
const OPENING = /[([{“‘¿¡]$/

/** Join text on both sides of a part that is left out, the way it would read had it never been written. */
function closeGap(left: string, right: string): string {
  const spaced = /[ \t]$/.test(left) || /^[ \t]/.test(right)
  let l = left.replace(/[ \t]+$/, '')
  const r = right.replace(/^[ \t]+/, '')
  if (!l || l.endsWith('\n') || !r || r.startsWith('\n')) return l + r
  if (CLOSING.test(r)) {
    // "at the beach, ⟦…⟧, and" → "at the beach, and"
    if (/[,;:]$/.test(l)) l = l.slice(0, -1)
    return l + r
  }
  if (OPENING.test(l)) return l + r
  return l + (spaced ? ' ' : '') + r
}

/**
 * Every marker swapped for its part's text, or left out when `bodyOf` gives null. A missing part is
 * left out as well. `bodyOf` may return the marker itself to keep it.
 */
function render(text: string, bodyOf: (part: number, raw: string) => string | null): string {
  if (!hasHidden(text)) return text
  let out = ''
  let gap = false
  let omitted = false
  let last = 0
  const add = (run: string) => {
    if (gap) out = closeGap(out, run)
    else out += run
    gap = false
  }
  for (const m of text.matchAll(ANY)) {
    if (m.index > last) add(text.slice(last, m.index))
    last = m.index + m[0].length
    const body = bodyOf(partOf(m), m[0])
    if (body == null) { gap = true; omitted = true } else add(body)
  }
  if (last < text.length) add(text.slice(last))
  else if (gap) out = out.replace(/[ \t]+$/, '')
  // A paragraph that was only hidden text goes with it
  return omitted ? out.replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, '\n\n').replace(/^\s*\n/, '') : out
}

/** The text as a reader sees it: hidden parts left out, without a trace. */
export function concealHidden(text: string): string {
  return render(text, () => null)
}

/** The text with the hidden parts put back. */
export function revealHidden(text: string, parts: HiddenParts | null | undefined): string {
  return render(text, (n) => parts?.[n] ?? null)
}

/** Shown, when there are parts to show; left out otherwise. */
export function readableText(text: string, parts: HiddenParts | null | undefined): string {
  return parts ? revealHidden(text, parts) : concealHidden(text)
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
 * The selection, without the spaces around it, and without markers at its very edges (they stay
 * where they are: an invisible one easily slips into a selection). A selection that cuts through a
 * marker can't be used.
 */
export function selectionSpan(text: string, start: number, end: number): Span {
  let s = Math.max(0, Math.min(start, end))
  let e = Math.min(text.length, Math.max(start, end))
  const marks = [...text.matchAll(ANY)].map((m) => ({ s: m.index, e: m.index + m[0].length, part: partOf(m) }))
  for (let moved = true; moved && s < e;) {
    moved = false
    while (s < e && /\s/.test(text[s])) { s++; moved = true }
    while (e > s && /\s/.test(text[e - 1])) { e--; moved = true }
    const head = marks.find((m) => m.s === s && m.e <= e)
    if (head) { s = head.e; moved = true }
    const tail = marks.find((m) => m.e === e && m.s >= s)
    if (tail) { e = tail.s; moved = true }
  }
  if (s >= e) return { ok: false, reason: 'empty' }
  const parts: number[] = []
  for (const m of marks) {
    if ((s > m.s && s < m.e) || (e > m.s && e < m.e)) return { ok: false, reason: 'cuts-marker' }
    if (m.s >= s && m.e <= e) parts.push(m.part)
  }
  return { ok: true, start: s, end: e, text: text.slice(s, e), parts }
}

/**
 * Swap `start..end` for the marker of `part`, quiet or stored. The space that joined the part to its
 * neighbours goes into the part, so the marker sits flush and the text left behind reads cleanly,
 * even in the editor where the marker is an invisible character: "at the beach with Ana, and"
 * keeps "at the beach⟦hidden 1⟧, and" with " with Ana" hidden.
 */
export function hideRange(text: string, start: number, end: number, part: number, quiet = false): { text: string; body: string; caret: number } {
  let s = start
  let e = end
  const head = text.slice(0, s)
  const tail = text.slice(e)
  const lineStart = s === 0 || /\n[ \t]*$/.test(head)
  const lineEnd = e === text.length || /^[ \t]*(\n|$)/.test(tail)
  const back = (re: RegExp) => { const m = re.exec(head); if (m) s -= m[0].length; return !!m }
  const ahead = (re: RegExp) => { const m = re.exec(tail); if (m) e += m[0].length; return !!m }
  if (lineStart && lineEnd) {
    // A whole line or paragraph: with the break before it (after it, at the very top)
    if (!back(/\s+$/)) ahead(/^\s+/)
  } else if (lineStart) {
    ahead(/^[ \t]+/)
  } else if (!back(/[ \t]+$/)) {
    ahead(/^[ \t]+/)
  }
  const m = quiet && part <= QUIET_MAX ? quietMarker(part) : marker(part)
  return { text: text.slice(0, s) + m + text.slice(e), body: text.slice(s, e), caret: s + m.length }
}

/** Put a hidden part back as plain text. */
export function unhidePart(text: string, part: number, body: string): string {
  return render(text, (n, raw) => (n === part ? body : raw))
}

/** Delete a hidden part's marker, closing the gap. */
export function dropPart(text: string, part: number): string {
  return render(text, (n, raw) => (n === part ? null : raw))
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
