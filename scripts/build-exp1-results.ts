// Builds seed/exp1_results.csv (the Exp 1 leaderboard's source) from two sources:
//   - the in-person focus sessions written by `TTS Focus Task/run_in_person.py`, one CSV per
//     session;
//   - the online SONA survey (/arena/sonasurvey): a CSV export of the sona_responses table
//     (Supabase table editor → Export), default seed/exp1_sona_responses.csv.
//
//   node --conditions=react-server scripts/build-exp1-results.ts \
//     [--from="../TTS Focus Task/in_person_results"] [--sona=seed/exp1_sona_responses.csv] \
//     [--out=seed/exp1_results.csv] [--exclude=1]
//
// SONA rows become the same columns: participant "sona-<first 8 hex of session_id>", provider
// from `model`, the 1–5 naturalness written as the survey's option text, and audioFile/trialNumber
// looked up in seed/exp1_stimuli.csv. Only Exp 1 rows are taken.
//
// What it does to the session rows, and why:
//   - drops the participants in --exclude (default 1: the experimenter's own pilot sessions,
//     which analyze_in_person.py also leaves out);
//   - prefixes participant IDs with "inperson-" so they never collide with online survey IDs;
//   - keeps only the columns seed.ts accepts (presentationOrder and replays are dropped).
// The result is checked with seed.ts's own parser before it is written.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseCsvRecords } from '../lib/csv.ts';
import { EXP1_SENTENCE, NATURALNESS_OPTIONS } from '../lib/experiments.ts';
import { parseExp1Results } from './seed.ts';

export const OUT_COLUMNS = [
  'participantID',
  'experiment',
  'trialNumber',
  'condition',
  'intendedQuestion',
  'stimulusText',
  'provider',
  'audioTake',
  'audioFile',
  'isAttentionCheck',
  'correctAnswer',
  'naturalness_rating',
  'human_or_ai',
  'question_answered',
  'attentionCheckResponse',
  'finalDistractionRating',
] as const;

export const PARTICIPANT_PREFIX = 'inperson-';
export const SONA_PREFIX = 'sona-';

/** The sona_responses export's header (the table's columns, in order). */
export const SONA_HEADER =
  'id,session_id,trial_index,experiment,model,clip,condition,variant,take,naturalness,human_or_ai,question_answered,intended_question,interpretation,intended_interpretation,listened_ms,response_ms,created_at';

function csvField(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export interface BuildResult {
  csv: string;
  /** In-person participant numbers, as in the session files. */
  participants: string[];
  /** SONA participant IDs as written (sona-xxxxxxxx). */
  sonaParticipants: string[];
  trials: number;
}

/** provider|condition → the stimulus row (its id and folder), from seed/exp1_stimuli.csv. */
function stimulusIndex(stimuliText: string): Map<string, { id: string; dirpath: string }> {
  const out = new Map<string, { id: string; dirpath: string }>();
  for (const r of parseCsvRecords(stimuliText).records) out.set(`${r.provider}|${r.condition}`, { id: r.id, dirpath: r.dirpath });
  return out;
}

/** The sona_responses export's Exp 1 rows, in the output columns. Throws on a malformed row. */
export function sonaRowsToExp1(text: string, stimuliText: string): Record<string, string>[] {
  const { header, records } = parseCsvRecords(text);
  if (header.join(',') !== SONA_HEADER) throw new Error(`Unexpected SONA export header: ${header.join(',')}`);
  const stimuli = stimulusIndex(stimuliText);
  const out: Record<string, string>[] = [];
  records.forEach((r, i) => {
    if (r.experiment !== '1') return;
    const row = i + 2;
    const s = stimuli.get(`${r.model}|${r.condition}`);
    if (!s) throw new Error(`SONA row ${row}: no Exp 1 stimulus for ${r.model}/${r.condition}`);
    const nat = Number(r.naturalness);
    if (!Number.isInteger(nat) || nat < 1 || nat > 5) throw new Error(`SONA row ${row}: bad naturalness "${r.naturalness}"`);
    if (!/^[0-9a-f]{8}-/.test(r.session_id)) throw new Error(`SONA row ${row}: bad session_id "${r.session_id}"`);
    out.push({
      participantID: SONA_PREFIX + r.session_id.slice(0, 8),
      experiment: 'focus',
      trialNumber: s.id,
      condition: r.condition,
      intendedQuestion: r.intended_question,
      stimulusText: EXP1_SENTENCE,
      provider: r.model,
      audioTake: r.take,
      audioFile: `${s.dirpath}/${r.clip}`,
      isAttentionCheck: 'false',
      naturalness_rating: NATURALNESS_OPTIONS[nat - 1],
      human_or_ai: r.human_or_ai,
      question_answered: r.question_answered,
    });
  });
  return out;
}

/** sessions: the text of each in-person session CSV; sona: the sona_responses export, if any.
 *  Pure apart from the stimuli it validates against. */
export function buildExp1Results(
  sessions: string[],
  exclude: Set<string>,
  stimuliText: string,
  sona?: string
): BuildResult {
  const lines = [OUT_COLUMNS.join(',')];
  const push = (row: Record<string, string>) => lines.push(OUT_COLUMNS.map((c) => csvField(row[c] ?? '')).join(','));
  const participants = new Set<string>();
  for (const text of sessions) {
    const { records } = parseCsvRecords(text);
    for (const r of records) {
      if (exclude.has(r.participantID)) continue;
      if (r.experiment !== 'focus') continue; // the practice item is not a trial
      participants.add(r.participantID);
      push({ ...r, participantID: PARTICIPANT_PREFIX + r.participantID });
    }
  }
  const sonaParticipants = new Set<string>();
  if (sona !== undefined) {
    for (const row of sonaRowsToExp1(sona, stimuliText)) {
      sonaParticipants.add(row.participantID);
      push(row);
    }
  }
  const csv = lines.join('\n') + '\n';
  const parsed = parseExp1Results(csv, stimuliText); // throws on anything seed.ts would reject
  return {
    csv,
    participants: [...participants].sort((a, b) => Number(a) - Number(b)),
    sonaParticipants: [...sonaParticipants],
    trials: parsed.filter((t) => !t.isAttentionCheck).length,
  };
}

function main() {
  const opt = (name: string) =>
    process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const from = opt('from') ?? path.join('..', 'TTS Focus Task', 'in_person_results');
  const out = opt('out') ?? path.join('seed', 'exp1_results.csv');
  const sonaPath = opt('sona') ?? path.join('seed', 'exp1_sona_responses.csv');
  if (opt('sona') && !existsSync(sonaPath)) throw new Error(`SONA export not found: ${sonaPath}`);
  const sona = existsSync(sonaPath) ? readFileSync(sonaPath, 'utf8') : undefined;
  const exclude = new Set((opt('exclude') ?? '1').split(',').filter(Boolean));
  const files = readdirSync(from).filter((f) => f.endsWith('.csv')).sort();
  if (files.length === 0) throw new Error(`no session CSVs in ${from}`);
  const res = buildExp1Results(
    files.map((f) => readFileSync(path.join(from, f), 'utf8')),
    exclude,
    readFileSync(path.join('seed', 'exp1_stimuli.csv'), 'utf8'),
    sona
  );
  writeFileSync(out, res.csv);
  console.log(
    `${out}: ${res.trials} trials from ${res.participants.length} in-person participants (${res.participants.join(', ')}; ` +
      `excluded ${[...exclude].join(', ') || 'none'}) and ${res.sonaParticipants.length} SONA participants` +
      (sona === undefined ? ` (no SONA export at ${sonaPath})` : ` (${sonaPath})`)
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (err) {
    console.error(`build-exp1-results failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}
