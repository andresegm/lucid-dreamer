# Lucid

A private dream journal. Write the night down before it fades, tag what returns, and watch recall — and lucidity — over time.

**Use it:** [lucid-dreamer.app](https://lucid-dreamer.app)

Sign up with email, confirm the address, and you only ever see your own dreams. Visitors who are not signed in land on a public page; signed-in users get a home dashboard.

React + Vite + Tailwind in `app/`. Supabase for Postgres, Auth, and an optional Whisper Edge Function in `supabase/`.

## What’s in the app

- **Home** — morning cue, tonight’s line, streak, recent dreams, 12-week recall
- **Write now / New dream** — dump, full entry, or voice (2 recordings per UTC day, 5 minutes each); a new entry written offline is kept on the device and uploads when the connection returns. Select text while writing or editing to **Add to new dream** (saved at once for the same date and taken out of this one, with Undo) or **Hide** it
- **Dreams** — search that matches parts of words and tag names, filters, same-night grouping, multi-select to tag or delete, undo after a delete
- **Tag page** — span, lucidity, related tags, the dreams themselves
- **Practice** — plan Wake Back To Bed nights and see how many you did, a suggested alarm time from your usual bedtime, a reality-check counter triggered by your own dream signs (from the last dream-sign scan when there is one, otherwise your most used tags), missed cues found in recent dreams, and lucidity counted per attempt
- **Night session** — a dim red screen for the WBTB wake-up: recall a dream, pick the moment you could have noticed or one of your scanned dream signs, rehearse it (MILD), log the attempt; works offline
- **Sleep** — bed and wake times, alarm, a daily sleep-hygiene checklist, WBTB, awakenings, restedness, and how each kind of night lines up with recall and lucidity
- **Stats** — Recall, Lucid (with an AI scan of your last 10–50 dreams for dream signs, once a day), Patterns (emotion radar, top tags, pairs)
- **Learn** — lucid dreaming basics, sleep stages, recall, journaling, induction methods
- **Tags** — rename, merge, color, tag every entry containing a word or phrase, and recurring words that aren’t tags yet
- **Hidden text** — any number of parts of a dream can be hidden. A hidden part is simply left out, and the text closes over the gap, so nothing in the dream, list previews, copies, export, search, auto-tag, the editor or the dream-sign scan shows that anything is missing. Settings → Privacy (or holding a dream’s date) plus the passcode shows the hidden parts of every dream; one tap hides them again (as does a reload)
- **Settings** — appearance (synced to your profile), auto-tag, auto-lock, locked tags and hidden text with one privacy passcode, calendar reminders (morning, bedtime, optional reality-check nudges and a WBTB alert), emotion-scan beta, export
- **Import** — an old journal from a Word document, notes (.txt, .md or pasted), a spreadsheet (.csv), another app’s .json, or a Lucid export. Each entry needs to start with its full date; the page shows what it found, and asks when 03/04 could be read two ways, before anything is saved. Files are read on the device
- **Privacy** — `/privacy` says what is stored and who handles it. Update `PrivacyPage.tsx` when that changes. Its form saves messages to `contact_messages`
- **Lucid Plus interest** — the public page and Settings collect emails from people who would pay for a Plus plan. Nothing is sold yet. The first 24 confirmed accounts are promised night sessions, the full practice plan and one dream-sign scan a month free for life (scans are still once a day for everyone until there is a paid plan); stats stay free for everyone: `founding_status()` says who has a place, and the offer disappears when they’re gone

## Run locally

You need the two public Supabase values from **Project Settings → API** (Project URL and the **anon / publishable** key). Never put the `service_role` key in the app.

```bash
cd app
cp .env.example .env        # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev                 # http://localhost:5173
```

`app/.env` is git-ignored. Point Supabase **Redirect URLs** at `http://localhost:5173/**` as well as production.

## Self-host

The live project already has tables, RLS, and Auth. Only do this for a **new** Supabase project.

1. Run in the SQL Editor, in order: `per-user.sql`, `lockdown.sql`, `profiles.sql`, `voice.sql`, `hardening.sql`, `sleep.sql`, `tag-lock.sql`, `practice.sql`, `dream-signs.sql`, `hidden-text.sql`, `plus-interest.sql`, `contact.sql`, `founding.sql`, `delete-account.sql`, and optionally `contact-alert.sql`
2. **Authentication → Email** — enable Email, Confirm email, and signup
3. **URL Configuration** — Site URL and redirects = your app origin
4. Deploy `app/` as a static SPA (Vercel: root `app`, `npm run build`, output `dist`) with the two `VITE_*` variables (plus optional `VITE_SENTRY_DSN` for error reports)

Voice is optional and billed to your OpenAI key (~$0.006/min). From the repo root, after `npx supabase login` and linking the project:

```bash
npx supabase secrets set OPENAI_API_KEY=sk-...
npx supabase functions deploy transcribe
```

Dream signs use the same OpenAI key. Run `dream-signs.sql`, then deploy the function. It sends the text of a user's last 10–50 visible dreams to OpenAI, once per account per UTC day. Set `OPENAI_SIGNS_MODEL` as a secret to change the model.

```bash
npx supabase functions deploy dream-signs
```

## Data

RLS on every table; each row is limited to `auth.uid()`.

- `dreams` — date, title, description, lucidity, induction, entry type, favorite
- `tags` / `dream_tags` — names unique per user; a `locked` tag hides itself and its dreams
- `visible_dreams` — dreams minus any with a locked tag, plus `search_text` and `tag_ids` for search and tag filters; the app reads dreams only through this view
- `profiles` — settings and Stats filters
- `dream_hidden` — hidden parts of a dream (dream, part number, text). The dream's text keeps a `⟦hidden N⟧` marker where each part was (an invisible character in the editor while hidden text isn't shown); the app reads this table only while hidden text is shown, to save, or to undo a delete. Until `hidden-text.sql` is run, Hide explains that it needs it and changes nothing
- `plus_interest` — emails left for Lucid Plus. Written only by `join_plus_interest()`; read it in the Supabase Table Editor. Until `plus-interest.sql` is run, the form says the email wasn’t saved
- `contact_messages` — messages from the privacy page, with the sender’s account if signed in. Written only by `send_contact_message()`; read them in the Supabase Table Editor. With `contact-alert.sql` and its two Vault secrets, each one emails you a note without the message in it, up to ten a day
- `practice_days` — one row per day: reality checks counted, and the night session done for that morning (cue, dream used). Until `practice.sql` is run, these stay on the device and upload once the table exists
- `voice_daily` — recordings used today (UTC), incremented only by `claim_voice_use()`
- `dream_sign_scans` — the day of the last dream-sign scan and its result, written only by the `dream-signs` function
