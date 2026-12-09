# Prosody Bench

A Next.js app that presents two human perception experiments on TTS/STS models — Experiment 1
(prosodic focus) and Experiment 2 (syntactic ambiguity) — ranks the models on a leaderboard, and
lets visitors take the survey trials themselves in an arena. Every displayed number is computed
from the seeded survey data in Supabase Postgres; arena submissions go to a separate `responses`
table that no page reads.

Pages: `/` (an intro), `/leaderboard`, `/arena`, `/record`, `/account` and `/privacy` (plus the
hidden `/arena/sonasurvey`; see "SONA survey"). The sub-nav
has Leaderboard, Arena and Record. The leaderboard shows one experiment at a time (`?exp=1` or
`?exp=2`; the old `/experiment-1` and `/experiment-2` addresses redirect there): its results table,
bar charts drawn from the same numbers, the acoustic plots, and example clips, with every
description behind an (i) button. The plot images in `public/plots` are copies of `PURM/plots/*.png`
renamed to the model keys in `lib/models.ts` (`lib/plots.ts` lists them; the Exp 2 ones are the per-sentence
`ambiguity_contours_{model}_{sentence}.png` from `scripts/plot_ambiguity_contours.py`); the site-name pill (top left) links to `/`, the user-icon pill (top right) links to `/account`,
and its cog opens a preferences menu (for now one row, Theme, with the Light/Dark switcher; the
only theme control). Every page ends with a centered footer line, "Made by Penn Phonetics Lab - Privacy policy", with the last two words linked to `/privacy`. APIs:
stimuli at `/stimuli/<file>` (static files), `POST /api/responses`, the SONA routes under `/api/sona/`, the
sign-in routes under `/api/auth/`, and the recording routes under `/api/recordings`.

### The intro page (`/`)

A scrollytelling story, "Meaning beyond words", in five full-viewport steps plus an ending with
"See the leaderboard" and "Try the arena". Behind the steps a pinned background crossfades
between five animated text-art pieces (`lib/intro-art.ts`, rendered by
`components/text-art.tsx`): characters in IBM Plex Mono, drawn into a grid at three brightness
levels and written as three stacked `<pre>` layers (three text writes per frame, ~24 fps). Only
the visible piece animates; animation stops when the story is scrolled away or the tab is
hidden, and `prefers-reduced-motion` gets static art and no scroll transitions. The art is
`aria-hidden`; the story is real text.

## Setup

Node **24 or newer** (native TypeScript type stripping) and, for local development and tests,
Docker (the local Supabase stack).

```bash
npm ci
cp .env.example .env.local      # then fill in the values (see below)
```

### Data: Supabase

All tables (`exp1_trials`, `exp2_trials`, `responses`, `users`, `sessions`, `recordings`, and the
SONA survey's `sona_*`) live in Supabase Postgres, and Record-tab uploads live in a private
Supabase Storage bucket. The schema is in `supabase/migrations/`. Only server code talks to
Supabase, over HTTPS with `@supabase/supabase-js` and the service-role key; every table has row
level security on with no policies, so the public (anon) key can read nothing. (HTTPS rather than
a Postgres TCP driver: it works from any host, serverless functions included.)

| Variable | Notes |
| --- | --- |
| `SUPABASE_URL` | e.g. `https://<project>.supabase.co`, or `http://127.0.0.1:54321` locally |
| `SUPABASE_SERVICE_ROLE_KEY` | the service-role (secret) key. Server-only: never prefix it `NEXT_PUBLIC_`; `lib/db/client.ts` imports `server-only`, so a client component that pulls it in fails the build |
| `SUPABASE_RECORDINGS_BUCKET` | optional, default `recordings` (the migration creates that bucket; create another by hand if you change it) |

### Local Supabase

```bash
npm run db:start   # supabase start: Postgres, PostgREST and Storage in Docker; applies migrations
npm run db:reset   # re-apply every migration to an empty database, then seed from seed/
npm run db:stop
```

`npx supabase status` prints the local URL and keys; put `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` from it in `.env.local` for `npm run dev`. The test scripts don't need
that: they run through `scripts/with-local-supabase.ts`, which always points them at the local
stack (and the DB tests refuse any other host).

## Seed the database

```bash
npm run seed                                   # idempotent: a table that has rows is left alone
npm run seed -- --fresh                        # replace the trial tables' rows (never responses/users/recordings)
npm run seed -- --exp1=path/to/results.csv     # also load Exp 1 results
```

`npm run seed` uses `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` from the environment (load
`.env.local` with e.g. `node --env-file=.env.local`, or export them). Each table is inserted in one
call (the `seed_exp1_trials` / `seed_exp2_trials` functions), so a failure leaves no partial table.

Inputs live in `seed/` (copied from the two survey folders, so the app reads nothing outside
this directory):

| File | From |
| --- | --- |
| `exp1_stimuli.csv` | `TTS Focus Task/chunk_includes/stimuli_focus.csv` |
| `exp2_stimuli.csv` | `TTS MOS Task_copy/chunk_includes/stimuli_ambiguity_baseline.csv` |
| `exp2_audio_sources.csv` | `TTS MOS Task_copy/chunk_includes/audio_sources.csv` |
| `exp2_results.csv` | `TTS MOS Task_copy/summary.csv` (Exp 2 results) |
| `exp1_sona_responses.csv` | export of the live `sona_responses` table (the online SONA survey) |
| `exp1_results.csv` | built by `scripts/build-exp1-results.ts` from `TTS Focus Task/in_person_results/` plus `exp1_sona_responses.csv` |

Exp 1 results have not been collected, so the Exp 1 columns show `—`. When the CSV exists
(the output of `analyze_results.py` on the Focus survey's PCIbex export; columns per
`TTS Focus Task/DEPLOYMENT.md`), `npm run seed` loads it into the empty `exp1_trials` table
without touching Exp 2.

Each experiment has its own table (`exp1_trials`, `exp2_trials`), and seeding a table that
already has rows is a no-op. The seeder hard-fails on an unexpected header, an unknown
`provider` (or one that was not in that experiment), a recording that is not in the stimulus
lists, an intended answer that disagrees with the recording, or an answer outside the survey's
options. Attention-check rows (the 244 blank-`provider` rows in the Exp 2 file) are stored
flagged and excluded from every metric; `training` rows in Exp 1 are dropped. A trial whose
answer to a question is missing (`NA` or blank, e.g. a timed-out trial) is left out of that
question's metric only. Exp 2 ground truth is the recording's variant (`a` → A, `b` → B),
checked against `intendedInterpretation`; the results' `audioFile` uses older folder names and
is stored for reference only. The leaderboard's counts come from three views
(`exp1_counts`, `exp2_counts`, `exp2_interp_by_sentence`); `tests/fixtures/baseline-metrics.json`
holds their expected output, captured from the SQLite version, and a unit test checks it.

## The audio (stimuli)

The stimuli live in https://github.com/justincxia/tts-sts-audio. The site serves only the clips
the experiments reference (250 for Exp 1, 510 for Exp 2's five sentences, ~143 MB) as static files
at `/stimuli/<basename>`, from `public/stimuli/` (gitignored). Alongside them a small manifest,
`data/stimuli-manifest.json` (also gitignored), lists which clips exist with their size and
duration; the server reads only that, never the audio. Both are produced by one of:

```bash
npm run fetch-stimuli                           # the commit pinned in audio.lock (what Vercel builds)
npm run copy-audio -- /path/to/tts-sts-audio    # from a clone you already have
```

Both fail if any referenced clip is missing. Without them the arena shows "Stimuli unavailable"
and the example players show "Audio unavailable".

**`audio.lock`** pins the exact `tts-sts-audio` commit the site serves, so a push to the audio repo
never changes a deployed study by itself. To ship new audio: push it to `tts-sts-audio`, put the
new commit in `audio.lock` (`git ls-remote https://github.com/justincxia/tts-sts-audio.git HEAD`),
commit and push; that deploy fetches it. The audio repo must stay public (or the build needs a
token to fetch it).

## The arena

`/arena` opens on a start screen: the instructions, the Experiment 1 / Experiment 2 choice and
a **Play now** button. Play now hides them for the rest of the visit (`sessionStorage`, so a
reload stays in the game; a small "Instructions" control brings the start screen back without
losing progress). The play screen is laid out to fit one screen without scrolling, down to
375×667: a header line ("Experiment 1 · Clip 3 of 54"), the clip, and one question at a time.

Questions are a picker card: the survey's wording, the options as rows, a "1 of 3" step
indicator, and Back / Next. Next needs a pick; Back keeps earlier answers and lets them be
changed; the last question has Submit, which also needs the clip to have been played through
once. Keys: the number or letter shown on a row picks it, Enter is Next / Submit, Space plays
or pauses.

The clip graphic is a real loudness meter, not decoration. On play, the `<audio>` element is
routed through a Web Audio `AnalyserNode` (`lib/loudness.ts`); every animation frame the RMS
level is read and written into the bar for the slice of the clip being played (48 bars, scaled
to the loudest reading so far). Nothing is drawn for a part of the clip that has not been
played, and the timeline clears on restart and on the next clip. Be aware of what this means
for Experiment 1: a louder word shows as taller bars, so the graphic can visually hint at the
emphasized word as the clip plays. (The reference site used fake bars for exactly that
reason.) With `prefers-reduced-motion`, or where Web Audio is unavailable, the graphic is a
plain progress bar.

## SONA survey

`/arena/sonasurvey` is the arena's Experiment 1 as a one-time study for SONA participants. It is
**hidden**: nothing on the site links to it (the sub-nav is left off the page; header and footer
stay), the page sets `<meta name="robots" content="noindex, nofollow">`, `next.config.ts` adds
`X-Robots-Tag: noindex, nofollow` for the route, and it is not listed in any robots.txt (which
would advertise it). Post the link on SONA as `…/arena/sonasurvey?id=%SURVEY_CODE%`.

Everything happens on the one URL: **consent** (`lib/sona-consent.ts`; "about N minutes" is the mean duration of the Exp 1
WAVs, read from their headers, × 49 + 15 s per clip, rounded up — about 14) → **instructions**
(the arena's) and an **audio check** (a fixed Exp 2 human recording, never one of the trials; a
generated tone if there is none) → **49 clips** (one take of every Exp 1 model × focus
condition except Grok TTS, which the survey leaves out (`SONA_EXCLUDED_MODELS`; the arena and
leaderboard keep it): 9 AI models × 5 plus the 4 human conditions, which have no "a"; takes
counterbalanced and order pseudorandomized, see below; the
arena's play screen, "Clip N of 49" and a progress bar; Back only
within a clip) → **name and email** → **thank-you**. Declining consent sends nothing.

- `POST /api/sona/session` (on consent) builds the block on the server (`buildSonaBlock` in
  `lib/sona.ts`; 503 unless it has exactly 49 clips) and stores it with the `?id=` (capped at 100
  chars), the user agent and the participant's rotation number in `sona_sessions`.
  - **Takes** are counterbalanced (Latin-square rotation): each real session takes the next
    number from `sona_next_rotation()`, and cell *i* (cells sorted) gets take
    *(rotation + i) mod n_takes*. So every 5 participants hear each AI take once (Human: every
    10), and one participant's takes are mixed. Debug sessions use a random rotation and draw no
    number. Sessions abandoned after consent still use their number.
  - **Order** is pseudorandom (Mix-style): shuffles from a random seed are redrawn until no model
    plays twice in a row (so the human clips are never adjacent) and no focus condition plays
    more than twice in a row. About 1 shuffle in 270 qualifies, about 1 ms per block.
- `POST /api/sona/responses` saves one answer to `sona_responses` (404 unknown session, 409
  completed, 400 unless the clip is the block's clip at that `trialIndex`; the answer itself goes
  through the arena's `validateResponseInput`). A repeat is 200 `{duplicate: true}`. The page
  keeps unsaved answers in localStorage (`sona_pending`) and retries them with exponential
  backoff (0.5 s doubling to 30 s), showing "Saving…".
- `POST /api/sona/complete` stores the name and email in `sona_contacts` (apart from the answers)
  and sets `completed_at`, only once every trial of the block has an answer (409 otherwise). A
  repeat with the same contact returns 200 `{duplicate: true}`; a different contact is 409.
- Progress lives in localStorage (`sona_state`, never the arena's keys), so a reload resumes at
  the same clip. If a stored clip has left the corpus, the page shows an error with the contact
  email instead of restarting.
- `SONA_COMPLETION_URL` (optional, server env): after the thank-you screen the participant is
  sent there, with `%SURVEY_CODE%` replaced by their URL-encoded SONA id (only if the link had an
  `?id=`).
- **Debug:** a debug session stores `debug = true` and keeps only the first 3 clips of the (still
  validated) 49-clip block; the page shows the session id in a corner badge and counts "of 3".
  Locally (no `SONA_DEBUG_KEY`, not production) `?debug=1` starts one. On the live site set
  `SONA_DEBUG_KEY` (server env, at least 16 characters, e.g. `openssl rand -hex 16`) and open
  `/arena/sonasurvey?id=<code>&debug=<key>`; any other `?debug=` value, `1` included, gives the
  full survey. With a key set, `?debug=1` no longer works locally either. Filter debug sessions
  out of any analysis.

The arena and the leaderboard never read or write the `sona_*` tables, and the survey never
touches `responses` or the trial tables.

## Run

```bash
npm run dev                    # http://localhost:3000
npm run build && npm start     # production build
```

## Google sign-in and recordings

Sign-in is optional: every page except `/record` (and the recordings list on `/account`) works
signed out, and arena responses are never linked to an account. Signed-in users can record
themselves reading each prompt on `/record` (Exp 1: "Molly mailed a melon." once per focus
condition, shown with the question it answers; Exp 2: each sentence once per interpretation),
and list, play and delete their own recordings on `/account`.

The flow is OpenID Connect's authorization code flow with `state`, `nonce` and PKCE (S256),
hand-rolled with `fetch` in `lib/auth.ts` (no dependency). Users and sessions are stored in
Supabase (`users`, `sessions`; only a SHA-256 of the session token is stored). Supabase Auth is not
used. The
session cookie `pb_session` is httpOnly, SameSite=Lax, 30 days, and `Secure` under
`NODE_ENV=production`.

| Variable | Needed for | Notes |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | sign-in | from the OAuth client below |
| `GOOGLE_CLIENT_SECRET` | sign-in | from the OAuth client below; keep it secret (a *sensitive* Vercel variable) |
| `APP_URL` | sign-in | public origin, e.g. `https://<project>.vercel.app` (or your own domain); the redirect URI is `$APP_URL/api/auth/callback`. Defaults to the request's own origin, which is fine for localhost |

Without both Google variables, `/account` shows "Sign-in isn't configured on this server"
instead of the button, and the rest of the site works as before.

### Google Cloud setup (once)

1. In the [Google Cloud Console](https://console.cloud.google.com/), create or pick a project.
2. **APIs & Services → OAuth consent screen** (Google Auth Platform → Branding/Audience):
   app name, support email; user type *External*. While the app is in *Testing*, add the Google
   accounts allowed to sign in under *Test users*. Scopes needed: `openid`, `email`, `profile`
   (non-sensitive).
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type *Web
   application*. Under **Authorized redirect URIs** add:
   - `http://localhost:3000/api/auth/callback` (local dev)
   - `https://<project>.vercel.app/api/auth/callback` (production; add your own domain too if you use one)
4. Copy the client ID and secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (a local
   `.env.local`, or Vercel's *Settings → Environment Variables*), and on Vercel also set
   `APP_URL=https://<project>.vercel.app`.

Google refuses sign-in inside iframes, so always open the site at its own address.

## Tests

```bash
npm run db:start    # once per boot: the local Supabase stack (Docker)
npm run test:unit   # node --test tests/unit/*.test.ts, one file at a time, against local Supabase
npm run test:e2e    # Playwright; first time: npx playwright install chromium
npm test            # both
npm run lint
```

Both suites run against the **local** Supabase stack, never the hosted project:
`scripts/with-local-supabase.ts` fills `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` from
`supabase status`, and the test helpers refuse a non-local host. Pure-logic unit tests (`csv`,
`metrics`, `response-input`, …) don't touch the database; the DB ones use unique keys and clean up
after themselves. The e2e suite runs `npm run db:reset` (every table emptied, migrations
re-applied, seeded from `seed/`), writes short tone fixture stimuli to `.test-data/audio` (served from there through `/api/audio`,
with their own manifest, so the real audio in `public/stimuli/` is never involved), and boots
its own dev server on port 3100 with a separate build directory (`.next-test`), so it runs
alongside `npm run dev` (which shares the local database, so expect it to be reset). The fixture stimuli are a tone that is quiet, then loud, which the arena's loudness-meter test relies on. It asserts the leaderboard's Exp 2 numbers exactly, the arena flow (start screen, one question at a time, Back, Submit gating, keys, fits one screen at 1280×800 and 375×667, loudness bars), the intro page (steps, links, reduced motion, 375px, no console errors, no requests to other hosts), the footer link on every page, the column sorting, that an
arena submission adds exactly one `responses` row, reveals nothing, and leaves the survey
tables unchanged; the cog menu; `/account` signed out and in; recording upload, listing,
playback access control and delete; and the SONA survey (declining sends nothing, a full `?debug=1`
run to `completed_at`, resume on reload, save retries, 375×667, hidden/noindex, arena untouched). Exp 1 metrics are covered by the unit tests via
`tests/fixtures/exp1_results.csv`.

Signing in under test uses `POST /api/auth/test-login`, which exists only when
`AUTH_TEST_BYPASS=1` (set by `playwright.config.ts`) and `NODE_ENV` is not `production`.
Playwright also sets placeholder Google credentials (so the sign-in button and the redirect to
Google can be checked) and Chromium's fake-microphone flags. No test performs a real Google
sign-in.

## Deployment (Vercel)

The site deploys to Vercel from the GitHub repo. `vercel.json` makes the build
`npm run vercel-build`: it fetches the audio pinned in `audio.lock` into `public/stimuli/` (failing
the build if any referenced clip is missing), then runs `next build`. Vercel serves the clips from
its CDN; server functions get the stimulus CSVs in `seed/` and the stimuli manifest through
`outputFileTracingIncludes` in `next.config.ts`. Node is pinned to 24 (`engines` in
`package.json`). All data is in Supabase. Vercel rejects request bodies over 4.5 MB, so Record-tab
uploads are capped at 4 MB.

1. **Supabase** (once): create the project, then from this repo
   `npx supabase link --project-ref <ref>` and `npx supabase db push --remote` (without
   `--remote`, the CLI targets the local stack whenever it is running). Seed the survey tables:
   `node --env-file=.env.local --disable-warning=ExperimentalWarning --conditions=react-server scripts/seed.ts`
   with `.env.local` holding the hosted `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`.
2. **Vercel project**: *Add New → Project*, import the GitHub repo; the framework is detected as
   Next.js and `vercel.json` sets the build command.
3. **Environment variables** (*Settings → Environment Variables*):

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | the secret (`sb_secret_…`) or legacy `service_role` key; mark it *Sensitive* |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | see "Google Cloud setup" |
   | `APP_URL` | `https://<project>.vercel.app` (or your domain) |
   | `SONA_COMPLETION_URL` | SONA's completion link with `%SURVEY_CODE%` (optional) |
   | `SUPABASE_RECORDINGS_BUCKET` | optional, default `recordings` |

   Set the Supabase variables for **Production** only unless you want preview deployments (one
   per branch) to read and write the real database; without them, preview deployments render
   the static pages but not the ones that need data.
4. **Google**: add `https://<project>.vercel.app/api/auth/callback` to the OAuth client's
   redirect URIs.
5. **Deploy** and check: `/leaderboard?exp=2` shows the numbers, `/arena` plays clips and an
   answer lands in `responses`, a signed-in recording plays back on `/account`, and
   `/arena/sonasurvey` shows the consent form.

### Moving data from the old SQLite version

Only needed if a deployment of the SQLite version collected data (`arena.db` and its recordings
folder). Stop that deployment first so nothing more is written, then
`npm run migrate-sqlite -- --sqlite=arena.db --recordings-dir=recordings --dry-run` (prints
per-table counts and anything it would skip), then the same without `--dry-run`, with the
hosted Supabase env set. It keeps ids, resets the identity sequences, copies the recording files
into the bucket, is safe to re-run, and verifies the result. The trial tables are not copied
(`npm run seed` loads them).

## Where things live

- `app/<route>/page.tsx` — thin server components wrapping `components/<route>-page.tsx` in `PageShell`
- `lib/models.ts` — the one model list (provider key, display name, which experiments)
- `lib/experiments.ts` — survey wording and conditions
- `lib/db/` — the only code that talks to Supabase: `client.ts` (the cached service-role client,
  `server-only`), `types.ts` (row types; the only part client components may import), and
  `trials.ts`, `responses.ts`, `auth.ts`, `recordings.ts`, `sona.ts`
- `supabase/migrations/` — the schema, views, seeding functions, RLS and the recordings bucket
- `lib/metrics.ts` — counts → displayed metrics, half-up rounding, sorting
- `lib/stimuli.ts`, `lib/clips.ts`, `lib/clip-manifest.ts` — stimulus lists, arena blocks, the audio allowlist
- `lib/response-input.ts` — arena submission validation (ground truth from the clip)
- `components/sona-survey-page.tsx`, `lib/sona.ts`, `lib/sona-consent.ts`, `lib/sona-duration.ts`, `lib/wav.ts`, `app/api/sona/` — the hidden SONA survey
- `components/arena-page.tsx`, `lib/loudness.ts` — the arena (start screen, question picker) and its Web Audio loudness meter
- `lib/theme.tsx` — light/dark tokens applied through inline styles, not Tailwind dark mode (not persisted)
- `components/site-header.tsx` — site name, account icon, cog preferences menu (`PREFERENCES` rows)
- `components/intro-page.tsx`, `components/text-art.tsx`, `lib/intro-art.ts` — the intro page
- `components/privacy-page.tsx` — the privacy policy (contains `[CONTACT NAME / EMAIL]` and `[TO BE DECIDED: …]` placeholders to fill in)
- `lib/auth.ts` — Google OIDC (state, nonce, PKCE) and cookie sessions; `lib/current-user.ts`, `lib/request-user.ts`
- `lib/prompts.ts`, `lib/recording-input.ts`, `lib/recordings-store.ts` — Record-tab prompts, upload checks, Storage bucket access
- `scripts/seed.ts`, `scripts/migrate-sqlite-to-supabase.ts`, `scripts/with-local-supabase.ts`
- `audio.lock`, `scripts/fetch-stimuli.ts`, `scripts/copy-audio.ts`, `scripts/prepare-stimuli.ts`, `lib/stimuli-manifest.ts` — the audio: pinned source, build-time copy into `public/stimuli/`, and the manifest the server reads
