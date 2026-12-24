import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { ContactForm } from '@/components/ContactForm'

/** Change this date whenever the text below changes. */
const UPDATED = 'December 24, 2026'

const LINK = 'text-fg underline decoration-[var(--accent)] underline-offset-2'

/** What the app stores and who else handles it. Keep in step with supabase/, lib/monitoring.ts and main.tsx. */
export function PrivacyPage() {
  const { email } = useAuth()
  const { hash } = useLocation()
  useEffect(() => {
    if (hash === '#contact') document.getElementById('contact')?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [hash])
  return (
    <main className="max-w-2xl mx-auto px-5 pb-24" style={{ paddingTop: 'max(2rem, calc(env(safe-area-inset-top, 0px) + 1rem))' }}>
      <Link to="/" className="text-sm text-muted hover:text-fg">← Back to Lucid</Link>
      <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-6">Privacy</h1>
      <p className="text-sm text-muted mt-2">Last updated {UPDATED}</p>

      <p className="text-lg leading-relaxed mt-6">
        Your dreams are yours. Other people using Lucid can’t see them, they aren’t sold, and there are no ads. This page says what is kept, who else handles it, and how to have it removed.
      </p>

      <Part title="What Lucid keeps">
        <List>
          <li><B>Your account:</B> your email address, and your password in scrambled form.</li>
          <li><B>Your journal:</B> dreams, tags, hidden text, and the dream signs found in a scan.</li>
          <li><B>Your nights:</B> sleep logs, practice sessions and reality checks, if you use them.</li>
          <li><B>Your settings</B>, and how many voice recordings you’ve used each day.</li>
          <li><B>Lucid Plus:</B> your email, if you ask to hear when it opens. It is used only for that.</li>
          <li><B>Messages you send us:</B> the text and your email, used to answer you.</li>
        </List>
        <p>Dreams can say a lot about a person, including their health, beliefs or sex life. You decide what to write, and you can delete any of it.</p>
      </Part>

      <Part title="Who can read your dreams">
        <p>
          Each account can only open its own journal. Dreams are encrypted on their way to the database, but they are not end-to-end encrypted: whoever runs Lucid could technically read them in the database. Locked tags and hidden text keep dreams from someone holding your phone, not from the people running the service.
        </p>
      </Part>

      <Part title="When dreams go to OpenAI">
        <p>Only when you use one of these two features:</p>
        <List>
          <li><B>Dream-sign scan:</B> sends the titles, dates and text of your latest dreams, up to 50. Hidden text and dreams under a locked tag are left out.</li>
          <li><B>Voice:</B> sends your recording to be turned into text. Lucid doesn’t keep the recording.</li>
        </List>
        <p>
          OpenAI says it doesn’t train its models on this data by default, and may keep it for up to 30 days to check for abuse, or longer if the law requires it. See{' '}
          <a className={LINK} href="https://developers.openai.com/api/docs/guides/your-data" target="_blank" rel="noreferrer">OpenAI’s data page</a>.
        </p>
      </Part>

      <Part title="Other companies involved">
        <List>
          <li><B>Supabase</B> stores accounts and journals, in the United States.</li>
          <li><B>Resend</B> sends account emails, such as the one that confirms your address. It keeps your email address and those messages for 30 days, in the United States. Your dreams are never in them, and Lucid doesn’t track whether you open them.</li>
          <li><B>Vercel</B> hosts the site, and counts visits and page speed: the page address, and the kind of device and browser.</li>
          <li><B>Sentry</B> receives a report when something breaks. Search terms, account details and database rows are stripped out first.</li>
        </List>
        <p>Like any website, these services see your IP address when your browser connects.</p>
      </Part>

      <Part title="What stays on your device">
        <p>
          Your browser stores your sign-in, some settings, unfinished drafts, and dreams written offline until they upload. On a shared device, finish or discard drafts and clear the site’s data when you’re done. A journal you try on the public page, or preview before importing, is read in your browser and not sent anywhere until you add it.
        </p>
      </Part>

      <Part title="How long it’s kept, and how to remove it">
        <List>
          <li><B>One dream:</B> delete it in the app and it is removed from the database.</li>
          <li><B>A copy of your journal:</B> Settings → Export. Unlock tags and show hidden text first to include them.</li>
          <li><B>Your whole account:</B> Settings → Delete account. Your journal, your account, your email on the Plus list and any messages you sent us are erased straight away.</li>
          <li><B>If you can’t sign in, or are only on the Plus list:</B> <a className={LINK} href="#contact">ask below</a>, and it will be deleted for you.</li>
        </List>
        <p>Otherwise it’s kept for as long as you have an account.</p>
      </Part>

      <Part title="Your rights">
        <p>
          Depending on where you live, you may have a legal right to see, correct, export or delete your data, to withdraw your consent, and to complain to your data protection authority. You can ask for any of these wherever you live.
        </p>
      </Part>

      <Part title="Age">
        <p>Lucid isn’t meant for anyone under 16.</p>
      </Part>

      <Part title="Changes">
        <p>If this page changes, the date at the top changes with it.</p>
      </Part>

      <Part title="Contact" id="contact">
        <p>Ask a question, report a problem, or have your data removed. If it’s about your account, sign in first if you can, so we know the message is yours.</p>
        <ContactForm email={email ?? ''} />
      </Part>
    </main>
  )
}

function Part({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="mt-10">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="grid gap-3 mt-3 text-muted leading-relaxed">{children}</div>
    </section>
  )
}

const List = ({ children }: { children: ReactNode }) => <ul className="grid gap-2 list-disc pl-5">{children}</ul>
const B = ({ children }: { children: ReactNode }) => <span className="text-fg font-medium">{children}</span>
