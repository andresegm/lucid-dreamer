import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlarmClock, BedDouble, Eye, EyeOff, GraduationCap, Mic, Moon, Tags, WifiOff } from 'lucide-react'
import { justDeleted } from '@/lib/account'
import { nearMissesIn } from '@/lib/nearMiss'
import { parseJournal, type JournalImport } from '@/lib/impex'
import type { DateOrder } from '@/lib/journalDates'
import { SIGN_CATEGORY_LABELS, type SignCategory } from '@/lib/signScan'
import { ImportPreview } from '@/components/ImportPreview'
import { FoundingOffer } from '@/components/FoundingOffer'
import { StatsDemo } from '@/components/StatsDemo'
import { PLUS_PRICE, PlusInterest } from '@/components/PlusInterest'

const SIGNUP = '/login?mode=signup'

/** The dream the page follows. The moments in it are found by the same code the app uses. */
const DREAM = 'I was back at my old school, late for an exam nobody had told me about. My grandfather, who died years ago, was handing out the papers. I looked for my desk. The light switch by the door did nothing, which was weird. I sat down and wrote my name anyway. I remember thinking this can’t be real. Then the bell rang.'
const MOMENTS = nearMissesIn(DREAM, 5)

const SIGNS: { name: string; category: SignCategory; count: number; cue: string }[] = [
  { name: 'Lights that won’t work', category: 'action', count: 6, cue: 'When a switch does nothing, I’ll check whether I’m dreaming.' },
  { name: 'Grandfather alive again', category: 'form', count: 4, cue: 'When I’m talking with him, I’ll check whether I’m dreaming.' },
  { name: 'Back at the old school', category: 'recurring', count: 9, cue: 'When I’m in those hallways, I’ll check whether I’m dreaming.' },
]

const OLD_JOURNAL = `March 4, 2021
The flooded library

Books floating everywhere. Ana was reading underwater.

Sat 13 March 2021 - Too many stairs
The house kept adding floors.
#stairs #house

2021-04-02 Over the bay (lucid)
I looked at my hands and knew. Then I flew.`

const INSIDE = [
  { icon: Mic, title: 'Voice, for when typing wakes you up', body: 'Talk for up to five minutes and it becomes text you can edit.' },
  { icon: AlarmClock, title: 'Wake Back To Bed planner', body: 'Pick your nights. It suggests an alarm from your usual bedtime.' },
  { icon: BedDouble, title: 'A sleep log beside your dreams', body: 'Note bedtimes and wake-ups, and see how each kind of night lines up with recall.' },
  { icon: Tags, title: 'Tags that keep up', body: 'Tag every dream that mentions a word, and merge the near-duplicates.' },
  { icon: WifiOff, title: 'Works offline', body: 'Write a dream or run a night session with no signal. It uploads later.' },
  { icon: GraduationCap, title: 'The basics, explained', body: 'Sleep stages, recall, and the main induction methods, in plain words.' },
]

export function LandingPage() {
  return (
    <div className="ambient min-h-full">
      <header
        className="relative z-10 flex items-center justify-between gap-3 px-5 py-4 max-w-6xl mx-auto"
        style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl flex items-center justify-center" style={{ background: 'var(--accent)' }}>
            <Moon size={18} color="var(--accent-contrast)" aria-hidden />
          </div>
          <span className="font-semibold">Lucid</span>
        </div>
        <Link to="/login" className="btn btn-ghost">Sign in</Link>
      </header>

      <main className="relative z-10">
        {justDeleted && (
          <div className="max-w-6xl mx-auto px-5 pt-2">
            <p className="card text-sm" role="status">Your account and everything in it has been deleted.</p>
          </div>
        )}
        <section className="max-w-6xl mx-auto px-5 pt-8 sm:pt-16 pb-20 grid lg:grid-cols-[1.05fr_1fr] gap-10 lg:gap-16 items-center">
          <div>
            <h1 className="text-[2.6rem] sm:text-6xl font-semibold tracking-tight leading-[1.05] text-balance">
              Your dreams have tells. Learn to catch one.
            </h1>
            <p className="text-muted text-lg mt-6 leading-relaxed max-w-xl">
              Lucid is a private dream journal for people who want to lucid dream. It finds what keeps repeating in your dreams, then helps you rehearse noticing it.
            </p>
            <div className="flex flex-wrap gap-3 mt-8">
              <Link to={SIGNUP} className="btn btn-primary px-5 py-2.5">Start your journal</Link>
              <a href="#import" className="btn px-5 py-2.5">I already keep one</a>
            </div>
            <p className="text-sm text-muted mt-4">Free. Works in your browser, on phone or computer.</p>
          </div>
          <MarkedDream />
        </section>

        <section className="max-w-6xl mx-auto px-5 pb-20 grid lg:grid-cols-[1fr_1.05fr] gap-8 lg:gap-16 items-start">
          <div className="lg:pt-4">
            <h2 className="landing-h2">One odd moment is a story. The same one six times is a dream sign.</h2>
            <p className="text-muted mt-4 leading-relaxed max-w-lg">
              Once you have five dreams, Lucid can read up to 50 of your latest and point out what they share: people, places, and the things that never quite work. Each sign comes with a cue to practice while you’re awake.
            </p>
          </div>
          <div>
            <ul className="grid gap-2">
              {SIGNS.map((s) => (
                <li key={s.name} className="card">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium">{s.name}</span>
                    <span className="chip">{SIGN_CATEGORY_LABELS[s.category]}</span>
                    <span className="text-xs text-muted tabular-nums">{s.count} dreams</span>
                  </div>
                  <p className="text-sm text-muted mt-1">{s.cue}</p>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted mt-3">Example signs. Yours come from your own dreams.</p>
          </div>
        </section>

        <NightBand />

        <section id="stats" className="landing-anchor max-w-6xl mx-auto px-5 pt-20">
          <h2 className="landing-h2 max-w-2xl">See whether the practice is working.</h2>
          <p className="text-muted mt-4 mb-8 leading-relaxed max-w-2xl">
            Lucid counts for you: how many mornings you remember, how often you notice you’re dreaming, which technique got you there, and what keeps turning up in the same dreams.
          </p>
          <StatsDemo />
        </section>

        <ImportDemo />

        <Privacy />

        <section className="max-w-6xl mx-auto px-5 pb-20">
          <h2 className="landing-h2">Also in the journal</h2>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-7 mt-8">
            {INSIDE.map((f) => (
              <li key={f.title} className="flex gap-3">
                <f.icon size={18} className="text-accent shrink-0 mt-0.5" aria-hidden />
                <div>
                  <h3 className="font-medium">{f.title}</h3>
                  <p className="text-sm text-muted mt-1 leading-relaxed">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="plus" className="landing-anchor max-w-6xl mx-auto px-5 pb-20">
          <div className="card grid lg:grid-cols-2 gap-8 lg:gap-14" style={{ padding: 'clamp(1.25rem, 4vw, 2.5rem)' }}>
            <div>
              <h2 className="landing-h2">Free today. Would you pay for more?</h2>
              <p className="text-muted mt-4 leading-relaxed">
                Everything on this page is free right now. We’re considering a paid plan, Lucid Plus, at {PLUS_PRICE}. If you’d want it, say so and we’ll write to you if it opens.
              </p>
              <FoundingOffer />
            </div>
            <div>
              <h3 className="font-medium">What Plus would include</h3>
              <ul className="text-sm text-muted mt-2 mb-5 grid gap-1.5 list-disc pl-5">
                <li>Regular dream-sign scans</li>
                <li>More voice recording</li>
                <li>Night sessions and the full practice plan</li>
              </ul>
              <PlusInterest source="landing" />
              <p className="text-xs text-muted mt-3">Writing, tags, search, stats, privacy, import and export would stay free.</p>
            </div>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-5 pb-24">
          <h2 className="landing-h2">Tomorrow morning, write down whatever is left.</h2>
          <p className="text-muted mt-3">A single image counts as a first entry.</p>
          <Link to={SIGNUP} className="btn btn-primary px-5 py-2.5 mt-6">Start your journal</Link>
        </section>
      </main>

      <footer className="relative z-10 max-w-6xl mx-auto px-5 pb-10 text-sm text-muted flex gap-5">
        <Link to="/privacy" className="hover:text-fg">Privacy</Link>
        <Link to="/privacy#contact" className="hover:text-fg">Contact</Link>
        <Link to="/login" className="hover:text-fg">Sign in</Link>
      </footer>
    </div>
  )
}

/** The dream with its missed moments underlined, and what kind of moment each one was. */
function MarkedDream() {
  const parts: ReactNode[] = []
  let at = 0
  const inOrder = MOMENTS.map((m) => ({ ...m, from: DREAM.indexOf(m.text) })).filter((m) => m.from >= 0).sort((a, b) => a.from - b.from)
  for (const m of inOrder) {
    parts.push(DREAM.slice(at, m.from), <span key={m.from} className="tell">{m.text}</span>)
    at = m.from + m.text.length
  }
  parts.push(DREAM.slice(at))
  return (
    <figure className="card" style={{ padding: 'clamp(1.25rem, 3vw, 2rem)' }}>
      <p className="text-xs text-muted mb-3">Tuesday, 7:10 am</p>
      <p className="text-lg leading-[1.85] text-muted">{parts}</p>
      <figcaption className="text-sm mt-5 pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
        <span className="font-medium">{inOrder.length} chances to notice.</span> <span className="text-muted">Lucid points out moments like these in the dreams you write.</span>
      </figcaption>
    </figure>
  )
}

/** The night session, cut down to its two steps that matter, in its own colors. */
function NightBand() {
  const [cue, setCue] = useState(MOMENTS[0]?.text ?? '')
  const [rehearsing, setRehearsing] = useState(false)
  return (
    <section className="night-band">
      <div className="max-w-6xl mx-auto px-5 py-16 sm:py-24 grid lg:grid-cols-[1fr_1.05fr] gap-10 lg:gap-16 items-center">
        <div>
          <p className="text-sm text-muted tabular-nums mb-3">4:30 am</p>
          <h2 className="landing-h2">Wake briefly, replay the dream, and catch it this time.</h2>
          <p className="mt-4 leading-relaxed max-w-lg" style={{ color: '#a9502d' }}>
            The night session walks you through MILD, a well-known lucid dreaming technique, in the few minutes before you fall back asleep. The screen stays dim and red to help you stay sleepy. Try it here.
          </p>
        </div>
        <div className="rounded-3xl border p-5 sm:p-7 grid gap-4 content-start lg:min-h-[27rem]" style={{ borderColor: 'var(--border-strong)' }}>
          {rehearsing ? (
            <div className="fade-in grid gap-4" aria-live="polite">
              <div>
                <h3 className="text-xl font-semibold tracking-tight">Now replay it, and catch it</h3>
                <p className="text-sm mt-2 leading-relaxed" style={{ color: '#a9502d' }}>Close your eyes. Run the dream again. When you reach this moment, you stop and know you’re dreaming.</p>
              </div>
              <div className="night-dream"><p className="leading-relaxed">{cue}</p></div>
              <div className="flex items-center gap-4 py-2">
                <span className="night-pulse shrink-0" aria-hidden />
                <p className="text-lg leading-snug font-medium">Next time I’m dreaming, I’ll remember I’m dreaming.</p>
              </div>
              <button type="button" className="btn w-full" onClick={() => setRehearsing(false)}>Pick another moment</button>
            </div>
          ) : (
            <>
              <h3 className="text-xl font-semibold tracking-tight">Where could you have noticed?</h3>
              <div className="grid gap-2">
                {MOMENTS.map((m) => (
                  <button key={m.text} type="button" className="night-option" data-active={cue === m.text} aria-pressed={cue === m.text} onClick={() => setCue(m.text)}>
                    <span className="text-xs block mb-0.5" style={{ color: '#a9502d' }}>{m.label}</span>
                    {m.text}
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-primary w-full" onClick={() => setRehearsing(true)}>Rehearse it</button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

const NOTHING: JournalImport = { rows: [], order: 'mdy', ambiguous: false, before: '', undated: 0 }

/** The real importer, running on whatever is in the box. */
function ImportDemo() {
  const [text, setText] = useState(OLD_JOURNAL)
  const [order, setOrder] = useState<DateOrder | undefined>()
  const latest = useDeferredValue(text)
  const found = useMemo(() => {
    try { return latest.trim() ? parseJournal('', latest, order) : NOTHING } catch { return NOTHING }
  }, [latest, order])
  return (
    <section id="import" className="landing-anchor max-w-6xl mx-auto px-5 py-20">
      <h2 className="landing-h2 max-w-2xl">Already have years of dreams? Bring them all at once.</h2>
      <p className="text-muted mt-4 leading-relaxed max-w-2xl">
        Paste your notes, or choose a Word document, a spreadsheet saved as CSV or another app’s export. If each dream starts with its date, Lucid splits them for you and shows what it found before saving. With a few dozen dreams in, you can look for your signs on day one.
      </p>
      <div className="grid lg:grid-cols-2 gap-4 lg:gap-6 mt-8 items-start">
        <div className="min-w-0">
          <label className="block">
            <span className="text-sm font-medium block mb-2">Your old notes</span>
            <textarea className="input font-mono !text-[13px]" style={{ minHeight: '21rem' }} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <p className="text-xs text-muted mt-2">Edit this, or paste some of your own. On this page it stays in your browser.</p>
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium mb-2">In your journal</p>
          {found.rows.length ? (
            <ImportPreview found={found} onOrder={setOrder} max={4} />
          ) : (
            <p className="text-sm text-muted card">No dated entries yet. Start each dream with its full date, like “March 4, 2021”.</p>
          )}
          <Link to={SIGNUP} className="btn btn-primary mt-5">Sign up and import mine</Link>
        </div>
      </div>
    </section>
  )
}

function Privacy() {
  const [shown, setShown] = useState(false)
  return (
    <section className="max-w-6xl mx-auto px-5 pb-20 grid lg:grid-cols-[1fr_1.05fr] gap-8 lg:gap-16 items-center">
      <div>
        <h2 className="landing-h2">Some dreams aren’t for anyone else.</h2>
        <p className="text-muted mt-4 leading-relaxed max-w-lg">
          Hide a sentence and the dream closes over the gap, so someone reading over your shoulder can’t tell it was there. Lock a tag and every dream that carries it disappears. Your passcode brings them back.
        </p>
        <p className="text-muted mt-4 leading-relaxed max-w-lg">
          Dreams leave Lucid for AI only when you ask: a dream-sign scan or a voice recording is sent to OpenAI. Hidden sentences and locked dreams are left out of scans. You can export your journal any time.
        </p>
      </div>
      <div className="card" style={{ padding: 'clamp(1.25rem, 3vw, 2rem)' }}>
        <p className="text-lg leading-[1.8]">
          We were on the ferry again, the one from when I was little.{' '}
          {shown && <><span className="hidden-part-shown fade-in">Marta was there and I told her I still think about her.</span>{' '}</>}
          The water was completely flat, like glass.
        </p>
        <button type="button" className="btn mt-5" aria-pressed={shown} onClick={() => setShown((v) => !v)}>
          {shown ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />} {shown ? 'Hide it again' : 'Show what’s hidden'}
        </button>
      </div>
    </section>
  )
}
