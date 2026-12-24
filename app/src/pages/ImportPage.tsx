import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Upload, X } from 'lucide-react'
import { importEntries } from '@/lib/api'
import { parseJournal, type JournalImport } from '@/lib/impex'
import type { DateOrder } from '@/lib/journalDates'
import { readJournalFile } from '@/lib/journalFile'
import { excerpt } from '@/lib/format'
import { ImportPreview, dreamCount } from '@/components/ImportPreview'
import { PageHeader, Spinner } from '@/components/ui'

const message = (e: unknown) => (e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e))

/** Enough dreams for a dream-sign scan (MIN_DREAMS in the dream-signs function). */
const SCAN_MIN = 5

export function ImportPage() {
  const [file, setFile] = useState<{ name: string; text: string } | null>(null)
  const [pasted, setPasted] = useState('')
  const [order, setOrder] = useState<DateOrder | undefined>()
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<{ created: number; skipped: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const text = useDeferredValue(file?.text ?? pasted)
  const name = file?.name ?? ''
  const parsed = useMemo<{ found: JournalImport | null; error: string | null }>(() => {
    if (!text.trim()) return { found: null, error: null }
    try {
      return { found: parseJournal(name, text, order), error: null }
    } catch (e) {
      return { found: null, error: message(e) }
    }
  }, [name, text, order])
  const { found } = parsed
  const busy = progress !== null

  // Leaving halfway keeps the dreams saved so far, but the person should know it isn't finished
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  async function open(f: File) {
    setReading(true)
    setError(null)
    setResult(null)
    setOrder(undefined)
    try {
      setFile({ name: f.name, text: await readJournalFile(f) })
    } catch (e) {
      setFile(null)
      setError(message(e))
    } finally {
      setReading(false)
    }
  }

  function clear() {
    setFile(null)
    setPasted('')
    setOrder(undefined)
    setError(null)
  }

  async function add() {
    if (!found?.rows.length || busy) return
    setError(null)
    setProgress({ done: 0, total: found.rows.length })
    try {
      const r = await importEntries(found.rows, (done, total) => setProgress({ done, total }))
      setResult(r)
      clear()
    } catch (e) {
      setError(`The import stopped: ${message(e)} Try again; dreams already added are skipped.`)
    } finally {
      setProgress(null)
    }
  }

  if (result) {
    return (
      <div className="max-w-2xl fade-in">
        <PageHeader title={result.created ? `${dreamCount(result.created)} added` : 'Nothing new to add'} />
        <div className="card">
          <p className="text-sm text-muted">
            {result.skipped > 0 && `${dreamCount(result.skipped)} already in your journal ${result.skipped === 1 ? 'was' : 'were'} skipped. `}
            {result.created >= SCAN_MIN && 'That’s enough to look for your dream signs: what your dreams keep returning to.'}
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            {result.created >= SCAN_MIN && <Link to="/stats#lucid" className="btn btn-primary">Find my dream signs</Link>}
            <Link to="/dreams" className="btn">See my dreams</Link>
            <button type="button" className="btn btn-ghost" onClick={() => setResult(null)}>Import another</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl fade-in">
      <PageHeader title="Import a journal" subtitle="From a notes app, a Word document, a spreadsheet saved as .csv, another app’s export, or a Lucid backup. Nothing is added until you’ve seen what was found." />

      <section className="card mb-4">
        {file ? (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 min-w-0 text-sm"><FileText size={16} className="text-accent shrink-0" aria-hidden /> <span className="truncate">{file.name}</span></span>
            <button type="button" className="btn btn-ghost btn-icon" onClick={clear} disabled={busy} aria-label="Use something else"><X size={16} /></button>
          </div>
        ) : (
          <>
            <label className="btn btn-primary inline-flex cursor-pointer">
              {reading ? <Spinner /> : <Upload size={16} />} Choose a file
              <input
                type="file"
                accept=".docx,.txt,.md,.csv,.tsv,.json,.xlsx,.xls,.ods,.numbers,text/plain,text/csv,application/json"
                className="sr-only"
                disabled={reading || busy}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void open(f)
                }}
              />
            </label>
            <span className="text-xs text-muted ml-3">.docx, .txt, .md, .csv, .json</span>
            <label className="block mt-5">
              <span className="label">Or paste it</span>
              <textarea
                className="input min-h-[11rem]"
                placeholder={'March 4, 2021\nI was back at my old school…\n\nMarch 9, 2021\nA house with too many stairs…'}
                value={pasted}
                disabled={busy}
                onChange={(e) => { setPasted(e.target.value); setError(null) }}
              />
            </label>
            <p className="text-xs text-muted mt-2">Start each dream with its full date, on a line of its own or before the title. Most ways of writing a date work.</p>
          </>
        )}
        {(error ?? parsed.error) && <p className="text-sm text-danger mt-3 break-words" role="alert">{error ?? parsed.error}</p>}
      </section>

      {found && (
        <section className="card" aria-live="polite">
          {found.rows.length === 0 ? (
            <p className="text-sm text-muted">No dated entries found. Each dream needs its date first, with the year: “March 4, 2021”, “4/3/2021” or “2021-03-04”.</p>
          ) : (
            <ImportPreview found={found} onOrder={setOrder}>
                {found.before && <p className="text-xs text-muted break-words">Left out, because it comes before the first date: “{excerpt(found.before, 120)}”</p>}
                {found.undated > 0 && <p className="text-xs text-muted">{found.undated.toLocaleString()} {found.undated === 1 ? 'row has' : 'rows have'} no date we could read and will be left out.</p>}
                <div>
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void add()}>
                    {busy ? <Spinner /> : null}
                    {progress ? `Adding ${progress.done.toLocaleString()} of ${progress.total.toLocaleString()}…` : `Add ${dreamCount(found.rows.length)}`}
                  </button>
                </div>
            </ImportPreview>
          )}
        </section>
      )}
    </div>
  )
}
