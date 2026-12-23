import type { ReactNode } from 'react'
import type { ImportDraft } from '@/lib/api'
import type { JournalImport } from '@/lib/impex'
import type { DateOrder } from '@/lib/journalDates'
import { concealHidden } from '@/lib/hidden'
import { excerpt, fmtDate, fmtDateRange, lucidityClass, lucidityLabel } from '@/lib/format'
import { Segmented } from '@/components/ui'

export function dreamCount(n: number): string {
  return `${n.toLocaleString()} ${n === 1 ? 'dream' : 'dreams'}`
}

/** What was found in a journal, before anything is saved. */
export function ImportPreview({ found, onOrder, max = 30, children }: { found: JournalImport; onOrder: (o: DateOrder) => void; max?: number; children?: ReactNode }) {
  const { rows } = found
  if (!rows.length) return null
  const days = rows.map((r) => r.date).sort()
  return (
    <div className="grid gap-3 min-w-0">
      <p>
        <span className="font-semibold">{dreamCount(rows.length)}</span>
        <span className="text-muted"> · {fmtDateRange(days[0], days[days.length - 1])}</span>
      </p>
      {found.ambiguous && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">03/04 in this journal means</span>
          <Segmented<DateOrder> value={found.order} onChange={onOrder} options={[{ value: 'mdy', label: 'March 4' }, { value: 'dmy', label: '3 April' }]} />
        </div>
      )}
      {children}
      <ul className="grid gap-2">
        {rows.slice(0, max).map((r, i) => <Row key={i} row={r} />)}
      </ul>
      {rows.length > max && <p className="text-sm text-muted">And {(rows.length - max).toLocaleString()} more.</p>}
    </div>
  )
}

function Row({ row }: { row: ImportDraft }) {
  const text = excerpt(concealHidden(row.description), 140)
  const title = concealHidden(row.title)
  return (
    <li className="rounded-xl border px-3.5 py-2.5 min-w-0" style={{ borderColor: 'var(--border)', background: 'var(--bg-elev)' }}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span className="tabular-nums">{fmtDate(row.date, 'MMM d, yyyy')}</span>
        {row.lucidity !== 'non-lucid' && <span className={`chip ${lucidityClass(row.lucidity)}`}>{lucidityLabel(row.lucidity)}</span>}
        {row.tagNames.slice(0, 4).map((t) => <span key={t} className="chip">{t}</span>)}
      </div>
      <div className="font-medium text-sm mt-1 truncate">{title}</div>
      {text && text !== title && <p className="text-sm text-muted mt-0.5 break-words">{text}</p>}
    </li>
  )
}
