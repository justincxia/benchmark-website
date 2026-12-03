// The hidden SONA survey (/arena/sonasurvey): its constants and pure rules. No Node builtins,
// because the survey's client component imports this module too. The data layer is
// lib/db/sona.ts; reading clip durations off disk is lib/sona-duration.ts.

import { cellOf, type ClipInfo } from './clips.ts';

/** Exp 1 models the survey leaves out (the arena and leaderboard keep them). */
export const SONA_EXCLUDED_MODELS: readonly string[] = ['grok_tts'];

/** Clips per survey block: every Exp 1 model × focus condition once, except SONA_EXCLUDED_MODELS
 *  (9 AI models × 5, plus the 4 human conditions; there is no human "a" recording).
 *  sona_responses accepts trial_index 0–53, so this may grow back to 54 without a migration. */
export const SONA_TRIALS = 49;
/**
 * A participant's block: every Exp 1 model × condition once (except SONA_EXCLUDED_MODELS), as
 * buildBlock's is, but neither the
 * takes nor the order are left purely to chance.
 *
 * Takes are counterbalanced (a Latin-square rotation): with the cells sorted, cell i gets take
 * index (rotation + i) mod its number of takes. `rotation` is the participant's number from
 * sona_next_rotation(), so any 5 consecutive participants hear each AI take exactly once
 * (Human, with 10 takes, every 10), and one participant hears a mix of take numbers.
 *
 * The order is pseudorandom (as in Mix, van Casteren & Davis 2006): a uniform shuffle redrawn
 * until it meets sonaOrderViolation's constraints, so it is a uniformly random order among the
 * acceptable ones.
 */
export function buildSonaBlock<T extends ClipInfo>(clips: readonly T[], rotation: number, rnd: () => number): T[] {
  const byCell = new Map<string, T[]>();
  for (const c of clips) {
    if (c.experiment !== 1 || SONA_EXCLUDED_MODELS.includes(c.provider)) continue;
    const takes = byCell.get(cellOf(c));
    if (takes) takes.push(c);
    else byCell.set(cellOf(c), [c]);
  }
  const r = Math.max(0, Math.floor(rotation));
  const drawn = [...byCell.keys()].sort().map((cell, i) => {
    const takes = byCell.get(cell)!.slice().sort((a, b) => a.take - b.take);
    return takes[(r + i) % takes.length];
  });
  for (let attempt = 0; attempt < SONA_ORDER_MAX_ATTEMPTS; attempt++) {
    const order = drawn.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (sonaOrderViolation(order) === null) return order;
  }
  throw new Error(`no acceptable order in ${SONA_ORDER_MAX_ATTEMPTS} shuffles`);
}

/** Shuffles tried before buildSonaBlock gives up (about 1 in 270 is acceptable for 49 clips). */
export const SONA_ORDER_MAX_ATTEMPTS = 200_000;
/** Longest run of one focus condition allowed in a row. */
export const SONA_MAX_CONDITION_RUN = 2;

/**
 * Why an order breaks the survey's constraints, or null if it does not:
 *   - the same model never plays twice in a row (so the human clips are never adjacent either);
 *   - no focus condition plays more than SONA_MAX_CONDITION_RUN times in a row.
 */
export function sonaOrderViolation(order: readonly ClipInfo[]): string | null {
  let run = 1;
  for (let i = 1; i < order.length; i++) {
    if (order[i].provider === order[i - 1].provider) return `${order[i].provider} twice in a row at ${i}`;
    run = order[i].condition === order[i - 1].condition ? run + 1 : 1;
    if (run > SONA_MAX_CONDITION_RUN) return `${order[i].condition} ${run} times in a row at ${i}`;
  }
  return null;
}

/** A debug session (see sonaDebugAllowed) keeps this many clips of its block. */
export const SONA_DEBUG_TRIALS = 3;

/** Shortest SONA_DEBUG_KEY honoured; a shorter one is treated as unset. */
export const SONA_DEBUG_KEY_MIN = 16;

/**
 * Whether a session request may be a 3-clip debug session. `value` is the request's `debug`
 * field (the page sends the ?debug= value). With SONA_DEBUG_KEY set (at least
 * SONA_DEBUG_KEY_MIN characters), only that exact key qualifies, in any environment, so on the
 * live site a participant guessing ?debug=1 still gets the full survey. Without a key, debug is
 * available only outside production, as ?debug=1 (or `true` from the tests).
 */
export function sonaDebugAllowed(value: unknown, opts: { key: string | undefined; production: boolean }): boolean {
  const key = opts.key?.trim() ?? '';
  if (key.length >= SONA_DEBUG_KEY_MIN) return typeof value === 'string' && sameString(value, key);
  return !opts.production && (value === true || value === '1');
}

/** Constant-time string equality (no Node builtins here: the client imports this module). */
function sameString(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i);
  return diff === 0;
}
/** Time budgeted per clip on top of the clip itself (listening again, three questions). */
export const SONA_SECONDS_PER_TRIAL = 15;
/** Mean clip length assumed when no clip's duration can be read. */
export const SONA_FALLBACK_CLIP_SEC = 1.9;
/** Longest SONA id kept (the ?id= in the study link); longer ones are cut. */
export const SONA_ID_MAX = 100;
export const SONA_NAME_MAX = 200;
export const SONA_EMAIL_MAX = 320;

/** localStorage keys. Never the arena's (`arena_*`). */
export const SONA_STATE_KEY = 'sona_state';
export const SONA_PENDING_KEY = 'sona_pending';

/** The wait before retry `attempt` (0-based) of a failed save: 0.5 s, doubling, at most 30 s. */
export function backoffMs(attempt: number): number {
  return Math.min(30_000, 500 * 2 ** Math.max(0, attempt));
}

/**
 * The consent form's "about N minutes": the mean clip duration × the number of clips, plus
 * SONA_SECONDS_PER_TRIAL per clip, rounded up to whole minutes. Durations that are not positive
 * finite numbers are ignored; with none left the mean is SONA_FALLBACK_CLIP_SEC.
 */
export function estimateMinutes(durationsSec: number[], trials = SONA_TRIALS): number {
  const ok = durationsSec.filter((d) => Number.isFinite(d) && d > 0);
  const mean = ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : SONA_FALLBACK_CLIP_SEC;
  return Math.ceil((mean * trials + trials * SONA_SECONDS_PER_TRIAL) / 60);
}

/**
 * Where to send a participant after the thank-you screen: `template` (SONA_COMPLETION_URL) with
 * every `%SURVEY_CODE%` replaced by their URL-encoded SONA id. Null (no redirect) without a
 * template or an id.
 */
export function completionRedirectUrl(template: string | null | undefined, sonaId: string | null | undefined): string | null {
  if (!template || !sonaId) return null;
  return template.split('%SURVEY_CODE%').join(encodeURIComponent(sonaId));
}

/** The ?id= value as stored: trimmed, cut to SONA_ID_MAX, null when absent or empty. */
export function normalizeSonaId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().slice(0, SONA_ID_MAX);
  return s === '' ? null : s;
}

export function isUuid(s: unknown): s is string {
  return typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

/**
 * A SONA answer must be for the clip its session's block has at that trial index. Returns an
 * error message, or null when `clip === block[trialIndex]`.
 */
export function checkTrialClip(block: readonly string[], trialIndex: unknown, clip: unknown): string | null {
  if (typeof trialIndex !== 'number' || !Number.isInteger(trialIndex) || trialIndex < 0 || trialIndex >= block.length)
    return `trialIndex must be an integer from 0 to ${block.length - 1}`;
  if (typeof clip !== 'string') return 'clip must be a string';
  if (block[trialIndex] !== clip) return `clip does not match trial ${trialIndex} of this session`;
  return null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Name and email, both required. Used by the contact form and by POST /api/sona/complete. */
export function validateContact(body: unknown): { value: { name: string; email: string } } | { error: string } {
  if (typeof body !== 'object' || body === null) return { error: 'body must be a JSON object' };
  const b = body as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const email = typeof b.email === 'string' ? b.email.trim() : '';
  if (name === '') return { error: 'Please enter your name.' };
  if (name.length > SONA_NAME_MAX) return { error: `Your name must be at most ${SONA_NAME_MAX} characters.` };
  if (email === '') return { error: 'Please enter your email address.' };
  if (email.length > SONA_EMAIL_MAX || !EMAIL_RE.test(email)) return { error: 'Please enter a valid email address.' };
  return { value: { name, email } };
}

/** Whether two contacts are the same person's (a repeated completion): same name, same email
 *  ignoring case. */
export function sameContact(a: { name: string; email: string }, b: { name: string; email: string }): boolean {
  return a.name.trim() === b.name.trim() && a.email.trim().toLowerCase() === b.email.trim().toLowerCase();
}

/**
 * The audio-check clip, never one of the trials: a recording of a human speaker from
 * Experiment 2 (a different sentence from the survey's), chosen deterministically so every
 * participant hears the same one. Null when the manifest has none (the page then plays a
 * generated tone).
 */
export function volumeCheckClip<T extends ClipInfo>(clips: readonly T[]): T | null {
  const pick = (xs: T[]) => xs.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))[0] ?? null;
  const exp2 = clips.filter((c) => c.experiment === 2);
  return pick(exp2.filter((c) => c.provider === 'human')) ?? pick(exp2.slice());
}
