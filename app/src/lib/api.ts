import { supabase } from './supabase'
import type { Dream, DreamFilters, DreamInput, DreamLite, Tag } from './types'
import { searchTerms } from './format'
import { DREAMS_CHANGED } from './toast'
import type { HiddenParts } from './hidden'

const DREAM_SELECT =
  'id, date, title, description, lucidity, induction_method, induction_notes, wbtb, entry_type, favorite, source, created_at, updated_at, dream_tags(tags(id, name, color))'
/** Dreams minus any carrying a locked tag. Every read goes here; writes go to `dreams`. */
const VISIBLE = 'visible_dreams'

/** The API returns at most 1,000 rows per request, so anything meant to be complete is read in pages. */
const API_PAGE = 1000

async function fetchEvery<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += API_PAGE) {
    const { data, error } = await page(from, from + API_PAGE - 1)
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < API_PAGE) return out
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapDream(row: any): Dream {
  const tags: Tag[] = (row.dream_tags ?? [])
    .map((dt: { tags: Tag | null }) => dt.tags)
    .filter(Boolean)
    .sort((a: Tag, b: Tag) => a.name.localeCompare(b.name))
  const { dream_tags: _omit, ...rest } = row
  void _omit
  return { ...rest, tags } as Dream
}

/** Resolve tag filters to a set of dream ids (or null when no tag filter is active). */
async function dreamIdsForTags(tagIds: string[], mode: 'any' | 'all'): Promise<string[] | null> {
  if (tagIds.length === 0) return null
  const data = await fetchEvery((from, to) =>
    supabase.from('dream_tags').select('dream_id, tag_id').in('tag_id', tagIds).order('dream_id').order('tag_id').range(from, to),
  )
  if (mode === 'any') return Array.from(new Set(data.map((r) => r.dream_id)))
  const counts = new Map<string, number>()
  for (const r of data) counts.set(r.dream_id, (counts.get(r.dream_id) ?? 0) + 1)
  return Array.from(counts.entries()).filter(([, n]) => n >= tagIds.length).map(([id]) => id)
}

/** Flips to false once the database turns out to have an older supabase/tag-lock.sql, without search_text and tag_ids. */
let richSearch = true

const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&')

/**
 * One page of the list. With the current tag-lock.sql applied, search matches parts of words and tag names, and tag
 * filters run in the database; without it, this falls back to whole-word search and id lists.
 */
export async function fetchDreams(
  filters: DreamFilters,
  page: number,
  pageSize: number,
): Promise<{ rows: Dream[]; count: number }> {
  if (richSearch) {
    const res = await dreamPage(filters, page, pageSize, null)
    if (!res.error) return { rows: (res.data ?? []).map(mapDream), count: res.count ?? 0 }
    if (res.error.code !== '42703') throw res.error
    richSearch = false
  }
  const ids = await dreamIdsForTags(filters.tags, filters.tagMode)
  if (ids !== null && ids.length === 0) return { rows: [], count: 0 }
  const { data, error, count } = await dreamPage(filters, page, pageSize, { ids })
  if (error) throw error
  return { rows: (data ?? []).map(mapDream), count: count ?? 0 }
}

function dreamPage(filters: DreamFilters, page: number, pageSize: number, legacy: { ids: string[] | null } | null) {
  let q = supabase.from(VISIBLE).select(DREAM_SELECT, { count: 'exact' })

  if (filters.from) q = q.gte('date', filters.from)
  if (filters.to) q = q.lte('date', filters.to)
  if (filters.lucidity.length) q = q.in('lucidity', filters.lucidity)
  if (filters.induction.length) q = q.in('induction_method', filters.induction)
  if (filters.favorites) q = q.eq('favorite', true)
  if (!filters.includeNotes) q = q.eq('entry_type', 'dream')

  const term = filters.q.trim()
  if (!legacy) {
    if (filters.tags.length) q = filters.tagMode === 'all' ? q.contains('tag_ids', filters.tags) : q.overlaps('tag_ids', filters.tags)
    // Every word must appear somewhere in the title, text, or tag names
    for (const word of searchTerms(term)) q = q.ilike('search_text', `%${escapeLike(word)}%`)
  } else {
    if (legacy.ids) q = q.in('id', legacy.ids)
    if (term.length >= 3) q = q.textSearch('search_vector', term, { type: 'websearch', config: 'english' })
    else if (term) {
      // Quoted so a comma or bracket in the term can't break the filter
      const safe = term.replace(/["\\]/g, '')
      if (safe) q = q.or(`title.ilike."%${safe}%",description.ilike."%${safe}%"`)
    }
  }

  switch (filters.sort) {
    case 'oldest':
      q = q.order('date', { ascending: true }).order('created_at', { ascending: true })
      break
    case 'title':
      q = q.order('title', { ascending: true })
      break
    default:
      q = q.order('date', { ascending: false }).order('created_at', { ascending: false })
  }

  const from = (page - 1) * pageSize
  return q.range(from, from + pageSize - 1)
}

/** Every row matching the filters, across pages. */
export async function fetchDreamsAll(filters: DreamFilters, pageSize = 200): Promise<Dream[]> {
  const first = await fetchDreams(filters, 1, pageSize)
  if (first.rows.length >= first.count || first.rows.length === 0) return first.rows
  const pages = Math.ceil(first.count / pageSize)
  const rest = await Promise.all(
    Array.from({ length: pages - 1 }, (_, i) => fetchDreams(filters, i + 2, pageSize)),
  )
  return [first.rows, ...rest.map((page) => page.rows)].flat()
}

export async function fetchDream(id: string): Promise<Dream | null> {
  const { data, error } = await supabase.from(VISIBLE).select(DREAM_SELECT).eq('id', id).maybeSingle()
  if (error) throw error
  return data ? mapDream(data) : null
}

/** Narrows Random dream to dreams carrying the given tags. */
export interface RandomTagFilter {
  tags: string[] // tag ids
  mode: 'any' | 'all'
}

/** Dreams only, and when tags are given, only those carrying them (`ids` is the older schema's fallback). */
function randomQuery(columns: string, countOnly: boolean, filter: RandomTagFilter | undefined, ids: string[] | null) {
  let q = supabase.from(VISIBLE).select(columns, countOnly ? { count: 'exact', head: true } : undefined).eq('entry_type', 'dream')
  if (!filter?.tags.length) return q
  if (ids) q = q.in('id', ids)
  else q = filter.mode === 'all' ? q.contains('tag_ids', filter.tags) : q.overlaps('tag_ids', filter.tags)
  return q
}

/**
 * Uniform random dream: each of the N dreams has probability 1/N.
 * Two round-trips (count + one-row range) — never loads the full journal.
 * Pass `excludeId` to prefer a different dream when more than one exists, and `filter` to pick
 * only among dreams with those tags. Returns null when nothing matches.
 */
export async function fetchRandomDream(excludeId?: string, filter?: RandomTagFilter): Promise<Dream | null> {
  const tagged = Boolean(filter?.tags.length)
  let ids: string[] | null = null
  if (filter && tagged && !richSearch) {
    ids = (await dreamIdsForTags(filter.tags, filter.mode)) ?? []
    if (!ids.length) return null
  }

  const { count, error: cErr } = await randomQuery('id', true, filter, ids)
  if (cErr && tagged && !ids && cErr.code === '42703') {
    // Older tag-lock.sql without tag_ids: filter by id list instead
    richSearch = false
    return fetchRandomDream(excludeId, filter)
  }
  if (cErr) throw cErr
  if (!count) return null

  let offset = Math.floor(Math.random() * count)
  let dream = await fetchDreamAtOffset(offset, filter, ids)
  if (excludeId && dream?.id === excludeId && count > 1) {
    offset = (offset + 1 + Math.floor(Math.random() * (count - 1))) % count
    dream = await fetchDreamAtOffset(offset, filter, ids)
  }
  return dream
}

async function fetchDreamAtOffset(offset: number, filter: RandomTagFilter | undefined, ids: string[] | null): Promise<Dream | null> {
  const { data, error } = await randomQuery(DREAM_SELECT, false, filter, ids)
    .order('id', { ascending: true })
    .range(offset, offset)
    .maybeSingle()
  if (error) throw error
  return data ? mapDream(data) : null
}

/**
 * One copy of the light journal, shared by Home, Stats, Practice and Sleep instead of each page
 * downloading every entry again. Every write below drops it, and so does a change announced
 * elsewhere (undo, an offline save uploading). The minute's limit only covers writes from another device.
 */
let journal: { at: number; promise: Promise<DreamLite[]> } | null = null
const JOURNAL_TTL_MS = 60_000

export function dropJournal() {
  journal = null
}
if (typeof window !== 'undefined') window.addEventListener(DREAMS_CHANGED, dropJournal)
// Never hand one account's journal to the next one signed in on this device
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') dropJournal()
})

/** Read-only: the same array is handed to every caller. */
export function fetchAllLite(): Promise<DreamLite[]> {
  if (journal && Date.now() - journal.at < JOURNAL_TTL_MS) return journal.promise
  const promise = loadAllLite()
  journal = { at: Date.now(), promise }
  promise.catch(() => { if (journal?.promise === promise) journal = null })
  return promise
}

async function loadAllLite(): Promise<DreamLite[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await fetchEvery<any>((from, to) =>
    supabase
      .from(VISIBLE)
      .select('id, date, lucidity, induction_method, entry_type, favorite, dream_tags(tags(id, name))')
      .order('date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  )
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return data.map((r: any) => ({
    id: r.id,
    date: r.date,
    lucidity: r.lucidity,
    induction_method: r.induction_method,
    entry_type: r.entry_type,
    favorite: r.favorite,
    tags: (r.dream_tags ?? []).map((dt: { tags: { id: string; name: string } | null }) => dt.tags).filter(Boolean),
  }))
}

/** Unlocked tags only, unless `includeLocked` (Settings, and to keep auto-tag away from locked names). */
export async function fetchTags(includeLocked = false): Promise<Tag[]> {
  let q = supabase.from('tags_with_counts').select('*').order('name', { ascending: true })
  if (!includeLocked) q = q.eq('locked', false)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []) as Tag[]
}

export async function fetchTag(id: string): Promise<Tag | null> {
  const { data, error } = await supabase.from('tags_with_counts').select('*').eq('id', id).eq('locked', false).maybeSingle()
  if (error) throw error
  return (data as Tag | null) ?? null
}

/** Create any tags that don't yet exist (case-insensitive) and return ids for all names. */
export async function ensureTags(names: string[]): Promise<Tag[]> {
  const byName = new Map<string, string>()
  for (const n of names.map((x) => x.trim()).filter(Boolean)) if (!byName.has(n.toLowerCase())) byName.set(n.toLowerCase(), n)
  const clean = Array.from(byName.values())
  if (!clean.length) return []
  const { data: existing, error } = await supabase.from('tags').select('id, name, color, locked')
  if (error) throw error
  const byLower = new Map((existing ?? []).map((t) => [t.name.toLowerCase(), t as Tag]))
  const missing = clean.filter((n) => !byLower.has(n.toLowerCase()))
  if (missing.length) {
    const { data: created, error: e2 } = await supabase
      .from('tags')
      .insert(missing.map((name) => ({ name })))
      .select('id, name, color, locked')
    if (e2) throw e2
    for (const t of created ?? []) byLower.set(t.name.toLowerCase(), t as Tag)
  }
  return clean.map((n) => byLower.get(n.toLowerCase())!)
}

async function setDreamTags(dreamId: string, tagIds: string[]) {
  dropJournal()
  const { error: delErr } = await supabase.from('dream_tags').delete().eq('dream_id', dreamId)
  if (delErr) throw delErr
  if (tagIds.length) {
    const { error } = await supabase.from('dream_tags').insert(tagIds.map((tag_id) => ({ dream_id: dreamId, tag_id })))
    if (error) throw error
  }
  dropJournal()
}

/**
 * Returns null when a locked tag hides the saved dream.
 * Pass `id` when the save may be retried (offline queue, undo): a row that already exists counts as saved.
 */
export async function createDream(
  input: DreamInput,
  source = 'app',
  id?: string,
  extra?: { created_at?: string; hidden?: HiddenParts },
): Promise<Dream | null> {
  const { tagIds, ...fields } = input
  const { hidden, ...more } = extra ?? {}
  const row = { ...fields, source, ...(id ? { id } : {}), ...more }
  const { data, error } = await supabase.from('dreams').insert(row).select('id').single()
  if (error && !(id && error.code === '23505')) throw error
  const dreamId: string = data?.id ?? id!
  await setDreamTags(dreamId, tagIds)
  if (hidden && Object.keys(hidden).length) await writeHiddenParts(dreamId, hidden, null)
  return fetchDream(dreamId)
}

export type ImportDraft = Omit<DreamInput, 'tagIds'> & { tagNames: string[]; hidden?: HiddenParts }

/** An entry is the same one if its date and text match; the title only counts when there is no text. */
const importKey = (d: { date: string; title: string; description: string }) => `${d.date}\n${d.description.trim() || d.title.trim()}`

/** Date + title + body only, for import dedupe. Avoids downloading tags and metadata. */
async function fetchImportKeys(): Promise<Set<string>> {
  const data = await fetchEvery((from, to) =>
    supabase.from('dreams').select('date, title, description').order('id', { ascending: true }).range(from, to),
  )
  return new Set(data.map(importKey))
}

const IMPORT_BATCH = 100

/** Saved in batches: an old journal can hold thousands of entries. A failed batch is taken back, so trying again picks up from there. */
export async function importEntries(rows: ImportDraft[], onProgress?: (done: number, total: number) => void): Promise<{ created: number; skipped: number }> {
  if (!rows.length) return { created: 0, skipped: 0 }
  const seen = await fetchImportKeys()
  const fresh = rows.filter((row) => {
    const key = importKey(row)
    return seen.has(key) ? false : !!seen.add(key)
  })
  const tags = await ensureTags(fresh.flatMap((r) => r.tagNames))
  const tagId = new Map(tags.map((t) => [t.name.toLowerCase(), t.id]))
  const now = Date.now()
  let created = 0
  try {
    for (let i = 0; i < fresh.length; i += IMPORT_BATCH) {
      const batch = fresh.slice(i, i + IMPORT_BATCH).map((row, n) => ({ row, id: crypto.randomUUID(), at: now + i + n }))
      const { error } = await supabase.from('dreams').insert(batch.map(({ row, id, at }) => {
        const { tagNames: _tags, hidden: _hidden, ...fields } = row
        void _tags; void _hidden
        // A moment apart, so dreams from the same night keep the order they had in the file
        return { ...fields, id, source: 'import', created_at: new Date(at).toISOString() }
      }))
      if (error) throw error
      try {
        const links = batch.flatMap(({ row, id }) =>
          Array.from(new Set(row.tagNames.map((n) => tagId.get(n.trim().toLowerCase())))).filter(Boolean).map((tag_id) => ({ dream_id: id, tag_id })))
        if (links.length) {
          const { error: linkErr } = await supabase.from('dream_tags').insert(links)
          if (linkErr) throw linkErr
        }
        for (const { row, id } of batch) if (row.hidden) await writeHiddenParts(id, row.hidden, null)
      } catch (e) {
        await supabase.from('dreams').delete().in('id', batch.map((b) => b.id))
        throw e
      }
      created += batch.length
      onProgress?.(created, fresh.length)
    }
  } finally {
    dropJournal()
  }
  return { created, skipped: rows.length - fresh.length }
}

/**
 * Returns null when a locked tag hides the saved dream.
 * `hidden`: parts written or changed in the form, and the parts its text still points to; any other part is deleted.
 * Parts the form never loaded (hidden text not shown) stay as they are.
 */
export async function updateDream(id: string, input: DreamInput, hidden?: { set: HiddenParts; keep: number[] }): Promise<Dream | null> {
  const { tagIds, ...fields } = input
  const { error } = await supabase.from('dreams').update(fields).eq('id', id)
  if (error) throw error
  await setDreamTags(id, tagIds)
  if (hidden) await writeHiddenParts(id, hidden.set, hidden.keep)
  return fetchDream(id)
}

/** Only the text: for splitting a dream while the rest of the form is still being edited. */
export async function updateDreamText(id: string, description: string): Promise<void> {
  const { error } = await supabase.from('dreams').update({ description }).eq('id', id)
  dropJournal()
  if (error) throw error
}

export async function deleteDream(id: string): Promise<void> {
  await keepHiddenForUndo([id])
  const { error } = await supabase.from('dreams').delete().eq('id', id)
  dropJournal()
  if (error) throw error
}

export async function deleteDreams(ids: string[]): Promise<void> {
  if (!ids.length) return
  await keepHiddenForUndo(ids)
  const { error } = await supabase.from('dreams').delete().in('id', ids)
  dropJournal()
  if (error) throw error
}

// ---------------------------------------------------------------------------------------------
// Hidden text (supabase/hidden-text.sql). Read only while hidden text is shown, to save, or to undo a delete.

const HIDDEN = 'dream_hidden'

function missingTable(e: unknown): boolean {
  const err = e as { code?: string; message?: string } | null
  return err?.code === '42P01' || err?.code === 'PGRST205' || /(could not find the table|does not exist).*dream_hidden|dream_hidden.*does not exist/i.test(err?.message ?? '')
}

let hiddenReady: Promise<boolean> | null = null

/** False until supabase/hidden-text.sql has been run. Nothing can be hidden before then. */
export function hiddenTextReady(): Promise<boolean> {
  if (hiddenReady) return hiddenReady
  const check = (async () => {
    const { error } = await supabase.from(HIDDEN).select('part').limit(1)
    if (!error) return true
    if (missingTable(error)) return false
    throw error
  })()
  hiddenReady = check
  // Only a yes is kept: the table may be added while the app is open
  check.then((ok) => { if (!ok && hiddenReady === check) hiddenReady = null }, () => { if (hiddenReady === check) hiddenReady = null })
  return check
}

/** The hidden parts of these dreams, by dream id. */
export async function fetchHiddenParts(dreamIds: string[]): Promise<Map<string, HiddenParts>> {
  const out = new Map<string, HiddenParts>()
  const ids = Array.from(new Set(dreamIds))
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from(HIDDEN).select('dream_id, part, body').in('dream_id', ids.slice(i, i + 100))
    if (error) {
      if (missingTable(error)) return out
      throw error
    }
    for (const r of data ?? []) out.set(r.dream_id, { ...out.get(r.dream_id), [r.part]: r.body })
  }
  return out
}

/** Every hidden part, for a backup made while hidden text is shown. */
export async function fetchAllHiddenParts(): Promise<Map<string, HiddenParts>> {
  const out = new Map<string, HiddenParts>()
  try {
    const data = await fetchEvery((from, to) =>
      supabase.from(HIDDEN).select('dream_id, part, body').order('dream_id').order('part').range(from, to),
    )
    for (const r of data) out.set(r.dream_id, { ...out.get(r.dream_id), [r.part]: r.body })
  } catch (e) {
    if (!missingTable(e)) throw e
  }
  return out
}

/** Write `set`; with `keep`, delete every other part of the dream. */
async function writeHiddenParts(dreamId: string, set: HiddenParts, keep: number[] | null): Promise<void> {
  const rows = Object.entries(set).map(([part, body]) => ({ dream_id: dreamId, part: Number(part), body, updated_at: new Date().toISOString() }))
  if (rows.length) {
    const { error } = await supabase.from(HIDDEN).upsert(rows, { onConflict: 'dream_id,part' })
    if (error) {
      if (missingTable(error)) throw new Error('Hidden text isn’t set up on the database yet (supabase/hidden-text.sql).')
      throw error
    }
  }
  if (keep) {
    let q = supabase.from(HIDDEN).delete().eq('dream_id', dreamId)
    if (keep.length) q = q.not('part', 'in', `(${keep.join(',')})`)
    const { error } = await q
    if (error && !missingTable(error)) throw error
  }
}

/** Move parts from one dream to another, when part of a dream becomes a dream of its own (or back). */
export async function moveHiddenParts(fromId: string, toId: string, parts: number[]): Promise<void> {
  if (!parts.length) return
  const { error } = await supabase.from(HIDDEN).update({ dream_id: toId }).eq('dream_id', fromId).in('part', parts)
  if (error && !missingTable(error)) throw error
}

export async function setHiddenParts(dreamId: string, set: HiddenParts): Promise<void> {
  if (Object.keys(set).length) await writeHiddenParts(dreamId, set, null)
}

/** A deleted dream takes its hidden parts with it; Undo puts them back from here. */
const deletedHidden = new Map<string, HiddenParts>()

async function keepHiddenForUndo(ids: string[]) {
  try {
    for (const [id, parts] of await fetchHiddenParts(ids)) deletedHidden.set(id, parts)
  } catch {
    /* the delete still goes ahead; only Undo would come back without them */
  }
}

/** Put a deleted dream back exactly as it was: same id, tags, and original date added. */
export async function restoreDream(d: Dream): Promise<void> {
  await createDream(
    {
      date: d.date,
      title: d.title,
      description: d.description,
      lucidity: d.lucidity,
      induction_method: d.induction_method,
      induction_notes: d.induction_notes,
      wbtb: d.wbtb,
      entry_type: d.entry_type,
      favorite: d.favorite,
      tagIds: d.tags.map((t) => t.id),
    },
    d.source,
    d.id,
    { created_at: d.created_at, hidden: deletedHidden.get(d.id) },
  )
  deletedHidden.delete(d.id)
}

export async function setFavorite(id: string, favorite: boolean): Promise<void> {
  const { error } = await supabase.from('dreams').update({ favorite }).eq('id', id)
  dropJournal()
  if (error) throw error
}

export async function renameTag(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('tags').update({ name }).eq('id', id)
  dropJournal()
  if (error) throw error
}

export async function deleteTag(id: string): Promise<void> {
  const { error } = await supabase.from('tags').delete().eq('id', id)
  dropJournal()
  if (error) throw error
}

export async function setTagColor(id: string, color: string | null): Promise<void> {
  const { error } = await supabase.from('tags').update({ color }).eq('id', id)
  if (error) throw error
}

export async function setTagLocked(id: string, locked: boolean): Promise<void> {
  const { error } = await supabase.from('tags').update({ locked }).eq('id', id)
  // Locking hides that tag's dreams from the journal
  dropJournal()
  if (error) throw error
}

/** Move every dream from `fromId` onto `intoId`, then delete `fromId`. */
export async function mergeTags(fromId: string, intoId: string): Promise<void> {
  if (fromId === intoId) return
  const data = await fetchEvery((from, to) =>
    supabase.from('dream_tags').select('dream_id').eq('tag_id', fromId).order('dream_id').range(from, to),
  )
  const ids = Array.from(new Set(data.map((r) => r.dream_id)))
  await appendDreamTags(ids.map((dream_id) => ({ dream_id, tag_id: intoId })))
  const { error: delErr } = await supabase.from('tags').delete().eq('id', fromId)
  dropJournal()
  if (delErr) throw delErr
}

/** Other dreams that share the most tags with this one, newest first among ties. */
export async function fetchRelatedDreams(
  dreamId: string,
  tagIds: string[],
  limit = 6,
): Promise<{ dream: Dream; shared: Tag[] }[]> {
  if (!tagIds.length) return []
  const { data, error } = await supabase
    .from('dream_tags')
    .select('dream_id, tags(id, name, color)')
    .in('tag_id', tagIds)
    .neq('dream_id', dreamId)
  if (error) throw error

  const byDream = new Map<string, Tag[]>()
  for (const r of data ?? []) {
    const raw = r.tags as Tag | Tag[] | null
    const tag = Array.isArray(raw) ? raw[0] : raw
    if (!tag) continue
    const list = byDream.get(r.dream_id) ?? []
    if (!list.some((t) => t.id === tag.id)) list.push(tag)
    byDream.set(r.dream_id, list)
  }
  const ranked = [...byDream.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, limit * 3)
  if (!ranked.length) return []

  const { data: rows, error: e2 } = await supabase
    .from(VISIBLE)
    .select(DREAM_SELECT)
    .in('id', ranked.map(([id]) => id))
    .eq('entry_type', 'dream')
  if (e2) throw e2

  const mapped = new Map((rows ?? []).map((r) => [r.id as string, mapDream(r)]))
  const dateOf = (id: string) => mapped.get(id)?.date ?? ''
  return ranked
    .filter(([id]) => mapped.has(id))
    .sort((a, b) => b[1].length - a[1].length || dateOf(b[0]).localeCompare(dateOf(a[0])))
    .slice(0, limit)
    .map(([id, shared]) => ({ dream: mapped.get(id)!, shared }))
}

/** Title and body of every visible entry, for phrase tagging. Paged past the API row cap. */
export async function fetchDreamTexts(): Promise<{ id: string; title: string; description: string }[]> {
  return fetchEvery((from, to) =>
    supabase.from(VISIBLE).select('id, title, description').order('id', { ascending: true }).range(from, to),
  )
}

/** Add tags without replacing ones already on the dream. */
export async function appendDreamTags(rows: { dream_id: string; tag_id: string }[]): Promise<void> {
  const seen = new Set<string>()
  const unique = rows.filter((r) => {
    const k = `${r.dream_id}:${r.tag_id}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  for (let i = 0; i < unique.length; i += 150) {
    const chunk = unique.slice(i, i + 150)
    const { error } = await supabase
      .from('dream_tags')
      .upsert(chunk, { onConflict: 'dream_id,tag_id', ignoreDuplicates: true })
    dropJournal()
    if (error) throw error
  }
}

export interface ProfileRow {
  settings: Record<string, unknown>
  stats: Record<string, unknown>
}

export async function fetchProfile(): Promise<ProfileRow | null> {
  const { data, error } = await supabase.from('profiles').select('settings, stats').maybeSingle()
  if (error) throw error
  return (data as ProfileRow | null) ?? null
}

export async function saveProfile(patch: { settings?: unknown; stats?: unknown }): Promise<void> {
  const { data: sessionData } = await supabase.auth.getSession()
  const uid = sessionData.session?.user.id
  if (!uid) return
  const { error } = await supabase.from('profiles').upsert({
    id: uid,
    ...patch,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

/** Everything, for export. */
export async function fetchAllFull(): Promise<Dream[]> {
  const data = await fetchEvery((from, to) =>
    supabase.from(VISIBLE).select(DREAM_SELECT).order('date', { ascending: true }).order('id', { ascending: true }).range(from, to),
  )
  return data.map(mapDream)
}
