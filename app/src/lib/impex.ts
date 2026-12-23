import type { EntryType, Lucidity } from './types'
import type { ImportDraft } from './api'
import { concealHidden, type HiddenParts } from './hidden'
import { localISO, titleFromDump } from './format'
import { dateAtStart, dateHeading, judgeOrder, localeOrder, skipToDate, type DateOrder } from './journalDates'

/**
 * Reads a journal from somewhere else: Lucid's own exports, spreadsheets and JSON from other apps, and plain
 * text (a notes app, a Word diary) where each entry starts with its date.
 */
export interface JournalImport {
  rows: ImportDraft[]
  order: DateOrder
  /** Dates like 03/04/2021 could be read either way; ask. */
  ambiguous: boolean
  /** Text above the first date, which belongs to no entry. */
  before: string
  /** Rows of a spreadsheet or JSON file left out for want of a date. */
  undated: number
}

function asLucidity(v: unknown): Lucidity {
  const s = String(v ?? '').trim().toLowerCase()
  if (/^(lucid|yes|true|s[ií])$/.test(s)) return 'lucid'
  if (s === 'semi-lucid' || s === 'semi') return 'semi-lucid'
  return 'non-lucid'
}

const asEntry = (v: unknown): EntryType => (String(v ?? '').toLowerCase() === 'note' ? 'note' : 'dream')
const asYes = (v: unknown) => /^(1|true|yes|★)$/i.test(String(v ?? '').trim())

/** A date cell. A full timestamp counts as the day it was where it was written, or here if that isn't known. */
function asDate(v: unknown, order: DateOrder, timeZone?: string): string | null {
  const s = String(v ?? '').trim()
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const d = new Date(s)
    if (Number.isNaN(d.getTime())) return null
    try {
      if (timeZone) return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
    } catch { /* unknown zone name */ }
    return localISO(d)
  }
  if (/^\d{10}$|^\d{13}$/.test(s)) return localISO(new Date(Number(s) * (s.length === 10 ? 1000 : 1)))
  return dateAtStart(skipToDate(s), order)?.iso ?? null
}

/** A backup made while hidden text was shown carries the parts beside the text's ⟦hidden N⟧ markers. */
function asHidden(v: unknown): HiddenParts | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const out: HiddenParts = {}
  for (const [k, body] of Object.entries(v)) if (/^\d+$/.test(k) && Number(k) > 0 && typeof body === 'string') out[k] = body
  return Object.keys(out).length ? out : undefined
}

function draft(partial: Partial<ImportDraft> & { date: string }): ImportDraft {
  const description = partial.description ?? ''
  return {
    date: partial.date,
    title: (partial.title ?? '').trim() || (description.trim() ? titleFromDump(concealHidden(description)) : 'Untitled'),
    description,
    lucidity: partial.lucidity ?? 'non-lucid',
    induction_method: partial.induction_method || null,
    induction_notes: partial.induction_notes || null,
    wbtb: Boolean(partial.wbtb),
    entry_type: partial.entry_type ?? 'dream',
    favorite: Boolean(partial.favorite),
    tagNames: partial.tagNames ?? [],
    ...(partial.hidden ? { hidden: partial.hidden } : {}),
  }
}

// ---------------------------------------------------------------------------------------------
// Rows with named fields: .json and .csv

type Fields = Record<string, unknown>

/** What other journals call each field, most likely first. */
const ALIASES = {
  date: ['date', 'dream_date', 'entry_date', 'day', 'night', 'creationdate', 'created_at', 'created', 'timestamp', 'datetime', 'fecha', 'data', 'datum'],
  title: ['title', 'dream_title', 'name', 'subject', 'headline', 'titulo', 'título', 'titre', 'titel'],
  description: ['description', 'dream', 'text', 'content', 'body', 'entry', 'dream_text', 'journal', 'details', 'notes', 'note', 'descripción', 'descripcion', 'sueño', 'texto'],
  tags: ['tags', 'tag', 'labels', 'keywords', 'categories', 'category', 'etiquetas'],
  lucidity: ['lucidity', 'lucid', 'is_lucid', 'lúcido', 'lucido'],
  favorite: ['favorite', 'favourite', 'starred', 'favorito'],
} as const

const fieldName = (k: string) => k.trim().toLowerCase().replace(/\?$/, '').replace(/[\s-]+/g, '_')
const pick = (r: Fields, field: keyof typeof ALIASES) => {
  const key = ALIASES[field].find((k) => r[k] !== undefined && r[k] !== null && r[k] !== '')
  return key ? r[key] : undefined
}

function asTags(v: unknown): string[] {
  const list = Array.isArray(v) ? v.map((t) => (typeof t === 'string' ? t : (t as { name?: string } | null)?.name ?? '')) : String(v ?? '').split(/[;,]/)
  return list.map((t) => t.trim().replace(/^#/, '')).filter(Boolean)
}

/** Some apps store text as Markdown: photo links to nowhere, and backslashes before punctuation. */
const unMarkdown = (s: string) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\\([\\`*_{}[\]()#+\-.!>])/g, '$1').trim()

function fromFields(list: Fields[], fallback: DateOrder, chosen?: DateOrder): JournalImport {
  const judged = judgeOrder(list.map((r) => String(pick(r, 'date') ?? '')), fallback)
  const order = chosen ?? judged.order
  const rows: ImportDraft[] = []
  let undated = 0
  for (const r of list) {
    const date = asDate(pick(r, 'date'), order, typeof r.timezone === 'string' ? r.timezone : undefined)
    let title = String(pick(r, 'title') ?? '').trim()
    let description = String(pick(r, 'description') ?? '')
    if (!title && !description.trim()) continue
    if (!date) { undated++; continue }
    if (r.creationdate !== undefined) {
      description = unMarkdown(description)
      const head = /^#{1,6} +(.+)\n+/.exec(description)
      if (head && !title) { title = head[1].trim(); description = description.slice(head[0].length) }
    }
    rows.push(draft({
      date,
      title,
      description,
      // 1 in a yes/no column; in a "lucidity" column it may be the bottom of a scale
      lucidity: String(r.lucid ?? r.is_lucid) === '1' ? 'lucid' : asLucidity(pick(r, 'lucidity')),
      induction_method: r.induction_method ? String(r.induction_method) : null,
      induction_notes: r.induction_notes ? String(r.induction_notes) : null,
      wbtb: asYes(r.wbtb),
      entry_type: asEntry(r.entry_type),
      favorite: asYes(pick(r, 'favorite')),
      tagNames: asTags(pick(r, 'tags')),
      hidden: asHidden(r.hidden),
    }))
  }
  return { rows, order, ambiguous: judged.ambiguous, before: '', undated }
}

function jsonFields(text: string): Fields[] {
  let raw: unknown
  try { raw = JSON.parse(text.replace(/^\uFEFF/, '')) } catch { throw new Error('That .json file is damaged or incomplete.') }
  const isRow = (v: unknown): v is Fields => !!v && typeof v === 'object' && !Array.isArray(v)
  let list: unknown = raw
  if (isRow(raw)) list = raw.dreams ?? raw.entries ?? Object.values(raw).find((v) => Array.isArray(v) && v.some(isRow))
  if (!Array.isArray(list)) throw new Error('No list of dreams in that .json file.')
  return list.filter(isRow).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [fieldName(k), v])))
}

/** Rows of cells. Quoted cells may hold separators, quotes ("") and line breaks, as dream text does. */
export function csvRows(text: string, sep = ','): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') { cur += '"'; i++ }
        else q = false
      } else cur += c
    } else if (c === '"' && cur === '') q = true
    else if (c === sep) { row.push(cur); cur = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(cur)
      cur = ''
      if (row.length > 1 || row[0] !== '') rows.push(row)
      row = []
    } else cur += c
  }
  row.push(cur)
  if (row.length > 1 || row[0] !== '') rows.push(row)
  return rows
}

/** The separator and column names, if the first line is a header with a date column. */
function csvHeader(text: string): { sep: string; names: string[] } | null {
  const first = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0]
  for (const sep of [',', ';', '\t']) {
    const names = csvRows(first, sep)[0]?.map(fieldName) ?? []
    if (names.length > 1 && names.some((n) => (ALIASES.date as readonly string[]).includes(n))) return { sep, names }
  }
  return null
}

function csvFields(text: string): Fields[] {
  const head = csvHeader(text)
  if (head) {
    const known = new Set<string>(Object.values(ALIASES).flat())
    return csvRows(text, head.sep).slice(1).map((cols) => {
      const r: Fields = {}
      head.names.forEach((n, i) => { if (r[n] === undefined) r[n] = cols[i] ?? '' })
      // No column we recognise as the dream: take the longest of the rest
      if (!ALIASES.description.some((k) => head.names.includes(k))) {
        r.description = head.names.filter((n) => !known.has(n)).map((n) => String(r[n] ?? '')).sort((a, b) => b.length - a.length)[0] ?? ''
      }
      return r
    })
  }
  // No header: a date, then the title if there are three columns or more, then the dream
  const sep = [',', ';', '\t'].find((s) => (csvRows(text, s)[0]?.length ?? 0) > 1) ?? ','
  return csvRows(text, sep).map((c) => (c.length > 2 ? { date: c[0], title: c[1], description: c[2], tags: c[3] } : { date: c[0], description: c[1] }))
}

// ---------------------------------------------------------------------------------------------
// Plain text

/** Lucid's own .txt export. */
function parseLucidTxt(text: string): ImportDraft[] {
  const out: ImportDraft[] = []
  for (const chunk of text.split(/\n-{10,}\n?/).map((c) => c.trim()).filter(Boolean)) {
    const lines = chunk.split('\n')
    const m = lines[0].match(/^(\d{1,2}\.\d{1,2}\.\d{4})\s+\|\s+(.+?)\s+\(([^)]+)\)( ★)?$/)
    const date = m && asDate(m[1], 'dmy')
    if (!date) continue
    const tagged = lines[1]?.startsWith('Tags:')
    const isNote = /^note/i.test(m[3])
    const [lucidity, induction] = m[3].split('·').map((s) => s.trim())
    out.push(draft({
      date,
      title: m[2],
      description: lines.slice(tagged ? 3 : 2).join('\n').trim(),
      lucidity: isNote ? 'non-lucid' : asLucidity(lucidity),
      induction_method: isNote ? null : induction || null,
      entry_type: isNote ? 'note' : 'dream',
      favorite: Boolean(m[4]),
      tagNames: tagged ? asTags(lines[1].slice(5)) : [],
    }))
  }
  return out
}

const TITLE_MAX = 80
const RULE = /^\s*[-=_*~]{3,}\s*$/
const HASHTAGS = /^\s*#[\p{L}\d_-]+(?:[\s,]+#[\p{L}\d_-]+)*\s*$/u
/** Short and not a finished sentence. */
const titleLike = (s: string) => s.length <= TITLE_MAX && !/[.,;:…]$/.test(s)

function entryFrom(date: string, rest: string, body: string[]): ImportDraft | null {
  let title = ''
  let lucidity: Lucidity = 'non-lucid'
  const tagNames: string[] = []
  const lines: string[] = []
  for (const line of body) {
    if (RULE.test(line)) continue
    const field = /^\s*(title|tags?|lucid|lucidity|t[ií]tulo|etiquetas|l[uú]cido)\s*:\s*(.+)$/i.exec(line)
    if (field) {
      if (/^t[ií]t/i.test(field[1])) title = field[2].trim()
      else if (/^l/i.test(field[1])) lucidity = asLucidity(field[2])
      else tagNames.push(...asTags(field[2]))
    } else if (HASHTAGS.test(line)) tagNames.push(...asTags(line.trim().replace(/[\s,]+/g, ',')))
    else lines.push(line.trimEnd())
  }
  while (lines.length && !lines[0].trim()) lines.shift()

  let heading = rest
  // "(lucid)" after the title is a label, not part of it
  const label = /\s*[[(](non-?lucid|semi-?lucid|lucid|l[uú]cido)[\])]\s*$/i.exec(heading)
  if (label) {
    lucidity = /^non/i.test(label[1]) ? 'non-lucid' : /^semi/i.test(label[1]) ? 'semi-lucid' : 'lucid'
    heading = heading.slice(0, label.index)
  }
  const hasBody = lines.some((l) => l.trim())
  if (heading && !title && hasBody && titleLike(heading)) title = heading
  else if (heading) lines.unshift(heading)
  // A short first line standing alone above the text is the title
  else if (!title && lines.length > 2 && !lines[1].trim() && titleLike(lines[0].trim())) {
    title = lines[0].trim().replace(/^#+\s*/, '')
    lines.splice(0, 2)
  }
  if (tagNames.some((t) => /^(lucid|l[uú]cido)$/i.test(t))) lucidity = 'lucid'

  const description = lines.join('\n').trim()
  return title || description ? draft({ date, title, description, lucidity, tagNames }) : null
}

function parseText(raw: string, fallback: DateOrder, chosen?: DateOrder): JournalImport {
  const lines = raw.replace(/^\uFEFF/, '').replace(/\r\n?|\u2028|\u2029/g, '\n').replace(/\u00A0/g, ' ').split('\n')
  const judged = judgeOrder(lines.filter((l) => dateHeading(l, fallback)), fallback)
  const order = chosen ?? judged.order
  const rows: ImportDraft[] = []
  const before: string[] = []
  let open: { date: string; rest: string; body: string[] } | null = null
  const close = () => {
    const entry = open && entryFrom(open.date, open.rest, open.body)
    if (entry) rows.push(entry)
  }
  for (const line of lines) {
    const head = dateHeading(line, order)
    if (head) {
      close()
      open = { date: head.iso, rest: head.rest, body: [] }
    } else (open ? open.body : before).push(line)
  }
  close()
  return { rows, order, ambiguous: judged.ambiguous, before: before.join('\n').trim(), undated: 0 }
}

/** `order` is the person's answer when dates were ambiguous; without it the file decides, then their locale. */
export function parseJournal(filename: string, text: string, order?: DateOrder, fallback: DateOrder = localeOrder()): JournalImport {
  const ext = /\.(\w+)$/.exec(filename.toLowerCase())?.[1]
  if (ext === 'json' || (ext !== 'csv' && /^\s*(\{|\[\s*[{\]])/.test(text))) return fromFields(jsonFields(text), fallback, order)
  if (ext === 'csv' || ext === 'tsv' || csvHeader(text)) return fromFields(csvFields(text), fallback, order)
  const own = parseLucidTxt(text.replace(/\r\n?/g, '\n'))
  if (own.length) return { rows: own, order: 'dmy', ambiguous: false, before: '', undated: 0 }
  return parseText(text, fallback, order)
}
