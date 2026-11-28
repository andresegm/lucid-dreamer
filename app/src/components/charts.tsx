import { Bar, BarChart, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ReactNode } from 'react'

export interface Slice { name: string; value: number; color: string }

/** Ring / donut chart with a big center label. */
export function Ring({ data, center, sub, size = 200, thickness = 22 }: { data: Slice[]; center: ReactNode; sub?: ReactNode; size?: number; thickness?: number }) {
  const total = data.reduce((a, b) => a + b.value, 0)
  const outer = size / 2
  const inner = outer - thickness
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={total ? data : [{ name: 'none', value: 1, color: 'var(--bg-elev-2)' }]}
            dataKey="value"
            innerRadius={inner}
            outerRadius={outer}
            startAngle={90}
            endAngle={-270}
            paddingAngle={total ? 2 : 0}
            cornerRadius={thickness / 2}
            stroke="none"
            isAnimationActive
          >
            {(total ? data : [{ color: 'var(--bg-elev-2)' }]).map((d, i) => (
              <Cell key={i} fill={d.color} />
            ))}
          </Pie>
          {total > 0 && <Tooltip content={<RingTip total={total} />} />}
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
        <div className="text-3xl font-semibold tabular-nums leading-none">{center}</div>
        {sub && <div className="text-xs text-muted mt-1.5">{sub}</div>}
      </div>
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function RingTip({ active, payload, total }: any) {
  if (!active || !payload?.length) return null
  const p = payload[0]
  return (
    <div className="card text-xs shadow-xl" style={{ padding: '.5rem .7rem' }}>
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ background: p.payload.color }} />
        <span className="font-medium">{p.name}</span>
      </div>
      <div className="text-muted mt-0.5 tabular-nums">{p.value} · {total ? Math.round((p.value / total) * 100) : 0}%</div>
    </div>
  )
}

export function Legend({ data }: { data: Slice[] }) {
  const total = data.reduce((a, b) => a + b.value, 0)
  return (
    <ul className="grid gap-1.5 text-sm">
      {data.map((d) => (
        <li key={d.name} className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: d.color }} />
          <span className="flex-1 truncate">{d.name}</span>
          <span className="tabular-nums text-muted">{d.value}</span>
          <span className="tabular-nums text-faint w-10 text-right">{total ? Math.round((d.value / total) * 100) : 0}%</span>
        </li>
      ))}
    </ul>
  )
}

export interface StackedPoint { label: string; [key: string]: number | string }

export function StackedBars({ data, series, height = 220 }: { data: StackedPoint[]; series: { key: string; color: string; name: string }[]; height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }} barCategoryGap="28%">
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
          <YAxis tick={{ fontSize: 11, fill: 'var(--text-faint)' }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip cursor={{ fill: 'color-mix(in srgb, var(--accent) 10%, transparent)' }} content={<BarTip />} />
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} stackId="a" fill={s.color} radius={i === series.length - 1 ? [5, 5, 0, 0] : 0} isAnimationActive />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export interface TrendPoint { label: string; lucid: number; semi: number; non: number; rate: number | null }

/**
 * Dreams per period as stacked bars (counts, left axis) with the lucid share as a line (right axis, 0–100%).
 * Counts alone hide the rate: a month of many non-lucid dreams looks like progress.
 */
export function TrendChart({ data, colors, height = 260 }: { data: TrendPoint[]; colors: { lucid: string; semi: string; non: string; rate: string }; height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 6, right: -14, left: -22, bottom: 0 }} barCategoryGap="28%">
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
          <YAxis yAxisId="n" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} axisLine={false} tickLine={false} allowDecimals={false} />
          <YAxis yAxisId="rate" orientation="right" domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: 'var(--text-faint)' }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: 'color-mix(in srgb, var(--accent) 10%, transparent)' }} content={<TrendTip />} />
          <Bar yAxisId="n" dataKey="non" name="Non-lucid" stackId="a" fill={colors.non} isAnimationActive />
          <Bar yAxisId="n" dataKey="semi" name="Semi-lucid" stackId="a" fill={colors.semi} isAnimationActive />
          <Bar yAxisId="n" dataKey="lucid" name="Lucid" stackId="a" fill={colors.lucid} radius={[5, 5, 0, 0]} isAnimationActive />
          <Line yAxisId="rate" dataKey="rate" name="Lucid share" type="linear" stroke={colors.rate} strokeWidth={2} dot={{ r: 2.5, fill: colors.rate, strokeWidth: 0 }} activeDot={{ r: 4 }} connectNulls={false} isAnimationActive />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function TrendTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload as TrendPoint
  const total = p.lucid + p.semi + p.non
  const rows = [
    { name: 'Lucid', value: p.lucid, color: 'var(--lucid)' },
    { name: 'Semi-lucid', value: p.semi, color: 'var(--semi)' },
    { name: 'Non-lucid', value: p.non, color: 'var(--nonlucid)' },
  ].filter((r) => r.value > 0)
  return (
    <div className="card text-xs shadow-xl" style={{ padding: '.5rem .7rem' }}>
      <div className="font-medium mb-1">{label} · {total} {total === 1 ? 'dream' : 'dreams'}</div>
      {rows.map((r) => (
        <div key={r.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
          <span className="text-muted">{r.name}</span>
          <span className="ml-auto tabular-nums pl-3">{r.value}</span>
        </div>
      ))}
      {p.rate != null && <div className="text-muted mt-1 tabular-nums">{p.rate}% lucid or semi</div>}
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function BarTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const total = payload.reduce((a: number, p: { value: number }) => a + (p.value || 0), 0)
  return (
    <div className="card text-xs shadow-xl" style={{ padding: '.5rem .7rem' }}>
      <div className="font-medium mb-1">{label} · {total}</div>
      {payload.filter((p: { value: number }) => p.value > 0).map((p: { name: string; value: number; color: string }) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{p.name}</span>
          <span className="ml-auto tabular-nums">{p.value}</span>
        </div>
      ))}
    </div>
  )
}

export function EmotionRadar({
  items,
  onSelect,
}: {
  items: { name: string; label: string; n: number }[]
  onSelect?: (name: string) => void
}) {
  const size = 320
  // Side labels hang outside the rings (Anger starts at x≈292, Confusion ends at x≈28), so leave room for them.
  const padX = 40
  const cx = size / 2
  const cy = size / 2
  const maxR = 104
  const labelR = 132
  const maxN = Math.max(1, ...items.map((i) => i.n))
  const n = items.length
  const angle = (i: number) => (-Math.PI / 2) + (i * 2 * Math.PI) / n
  const pt = (i: number, r: number) => ({ x: cx + r * Math.cos(angle(i)), y: cy + r * Math.sin(angle(i)) })
  const ring = (t: number) => items.map((_, i) => { const p = pt(i, maxR * t); return `${p.x},${p.y}` }).join(' ')
  const shape = items.map((it, i) => pt(i, (it.n / maxN) * maxR))
  const shapeD = shape.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z'
  const total = items.reduce((a, b) => a + b.n, 0)

  return (
    <svg viewBox={`${-padX} 0 ${size + 2 * padX} ${size}`} className="w-full max-w-[400px] mx-auto" role="img" aria-label="Emotion radar">
      {[1 / 3, 2 / 3, 1].map((t) => (
        <polygon key={t} points={ring(t)} fill="none" stroke="var(--border)" strokeWidth="1" />
      ))}
      {items.map((_, i) => {
        const p = pt(i, maxR)
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="var(--border)" strokeWidth="1" />
      })}
      {total > 0 && (
        <path
          d={shapeD}
          fill="color-mix(in srgb, var(--accent) 28%, transparent)"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {items.map((it, i) => {
        const p = pt(i, (it.n / maxN) * maxR)
        if (!it.n) return null
        return <circle key={it.name} cx={p.x} cy={p.y} r="3.5" fill="var(--accent)" />
      })}
      {items.map((it, i) => {
        const p = pt(i, labelR)
        const anchor = Math.abs(Math.cos(angle(i))) < 0.2 ? 'middle' : Math.cos(angle(i)) > 0 ? 'start' : 'end'
        const clickable = !!onSelect && it.n > 0
        return (
          <text
            key={it.name}
            x={p.x}
            y={p.y}
            textAnchor={anchor}
            dominantBaseline="middle"
            className="text-[11px]"
            fill={it.n ? 'var(--text)' : 'var(--text-faint)'}
            style={{ cursor: clickable ? 'pointer' : 'default', fontWeight: it.n ? 600 : 400 }}
            onClick={clickable ? () => onSelect(it.name) : undefined}
          >
            {it.label}
          </text>
        )
      })}
    </svg>
  )
}

export function HBarList({ items, max, color = 'var(--accent)' }: { items: { label: string; value: number; onClick?: () => void }[]; max?: number; color?: string }) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value))
  return (
    <ul className="grid gap-2">
      {items.map((it) => (
        <li key={it.label}>
          <button type="button" className="w-full text-left group" onClick={it.onClick} disabled={!it.onClick}>
            <div className="flex items-center justify-between text-sm mb-1">
              <span className="truncate group-hover:text-accent transition-colors">{it.label}</span>
              <span className="tabular-nums text-muted">{it.value}</span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-elev-2)' }}>
              <div className="h-full rounded-full transition-all" style={{ width: `${(it.value / m) * 100}%`, background: color }} />
            </div>
          </button>
        </li>
      ))}
    </ul>
  )
}
