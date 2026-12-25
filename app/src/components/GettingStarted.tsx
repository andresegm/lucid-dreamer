import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BellRing, CalendarPlus, Pencil, Upload } from 'lucide-react'
import { InstallApp } from '@/components/InstallApp'
import { useInstallState } from '@/lib/install'
import { downloadReminders } from '@/lib/reminders'
import { useSettings } from '@/lib/settings'

/** Enough dreams for a dream-sign scan (MIN_DREAMS in the dream-signs function). */
const SCAN_MIN = 5

/** Home for someone with nothing saved yet: where to start, instead of a day's worth of tasks. */
export function Welcome() {
  const { settings, update } = useSettings()
  const [added, setAdded] = useState(false)
  const install = useInstallState()

  return (
    <div className="grid gap-[var(--gap)] mb-5 lg:grid-cols-3">
      <Step icon={<Pencil size={18} />} title="Write a dream you remember" main>
        <p>Last night’s, or one from years ago. A single image is enough. Lucid marks the moments that could have told you it was a dream.</p>
        <Link to="/capture" className="btn btn-primary mt-3">Write it down</Link>
      </Step>

      <Step icon={<Upload size={18} />} title="Bring in your old journal">
        <p>From a notes app, a Word document, a .csv or another app. You see what was found before anything is added.</p>
        <Link to="/import" className="btn mt-3">Import a journal</Link>
      </Step>

      <Step icon={<BellRing size={18} />} title="Get a reminder when you wake">
        <p>Dreams fade fast. This puts a daily alert in your calendar, so it shows up even when Lucid is closed.</p>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <input
            type="time"
            className="input py-1.5 w-auto"
            aria-label="Wake-up time"
            value={settings.wakeTime}
            onChange={(e) => e.target.value && update({ wakeTime: e.target.value })}
          />
          <button
            type="button"
            className="btn"
            onClick={() => {
              downloadReminders({ wakeTime: settings.wakeTime, bedTime: settings.bedTime, morningOnly: true })
              setAdded(true)
            }}
          >
            <CalendarPlus size={16} /> Add to my calendar
          </button>
        </div>
        {added && <p className="text-xs mt-2 fade-in" role="status">If your calendar didn’t open, look for lucid-reminders.ics in your downloads.</p>}
        {(install === 'offered' || install === 'ios' || install === 'android') && (
          <div className="mt-4 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
            <p className="mb-1">To write from bed, keep Lucid on your home screen.</p>
            <InstallApp />
          </div>
        )}
      </Step>
    </div>
  )
}

function Step({ icon, title, main, children }: { icon: ReactNode; title: string; main?: boolean; children: ReactNode }) {
  return (
    <section className="card" style={main ? { borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)' } : undefined}>
      <h2 className="font-semibold flex items-center gap-2"><span className="text-accent shrink-0" aria-hidden>{icon}</span> {title}</h2>
      <div className="text-sm text-muted mt-1.5 leading-relaxed">{children}</div>
    </section>
  )
}

/** The same ways in, kept in reach for the first few dreams. */
export function EarlySteps({ dreams }: { dreams: number }) {
  const left = SCAN_MIN - dreams
  if (left <= 0) return null
  const link = 'text-fg underline decoration-[var(--accent)] underline-offset-2'
  return (
    <section className="card mb-5">
      <h2 className="font-semibold">{left} more {left === 1 ? 'dream' : 'dreams'} to your first dream signs</h2>
      <p className="text-sm text-muted mt-1 leading-relaxed">
        With {SCAN_MIN}, Lucid can look for what your dreams keep returning to. Kept a journal before? <Link to="/import" className={link}>Bring it in</Link>. Or <Link to="/settings#reminders" className={link}>get a reminder when you wake</Link>.
      </p>
    </section>
  )
}
