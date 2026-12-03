import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildExp1Results } from '../../scripts/build-exp1-results.ts';
import { parseExp1Results } from '../../scripts/seed.ts';

const STIMULI = readFileSync('seed/exp1_stimuli.csv', 'utf8');
const HEADER =
  'participantID,experiment,trialNumber,presentationOrder,condition,intendedQuestion,stimulusText,provider,audioTake,audioFile,replays,isAttentionCheck,correctAnswer,naturalness_rating,human_or_ai,question_answered,attentionCheckResponse,finalDistractionRating';
const session = (id: string) =>
  [
    HEADER,
    `${id},focus,52,1,attention_check,,,,,,,true,What happened?,,,,What happened?,`,
    `${id},focus,20,2,melon,What did Molly mail?,Molly mailed a melon.,gemini_live,1,Gemini 3.1 Flash Live Outputs/Focus/gemini_live_focus_melon_1.wav,0,false,,"3 - In between unnatural and natural",AI,What did Molly mail?,,`,
    `${id},focus,53,3,broad,What happened?,Molly mailed a melon.,human,9,Human Outputs/Focus/human_focus_broad_9.wav,2,false,,4 - Mostly natural,Human,What happened?,,`,
  ].join('\n');

test('in-person sessions become a seedable Exp 1 CSV: pilot rows dropped, IDs prefixed', () => {
  const res = buildExp1Results([session('1'), session('2')], new Set(['1']), STIMULI);
  assert.deepEqual(res.participants, ['2']);
  assert.equal(res.trials, 2);
  const rows = parseExp1Results(res.csv, STIMULI);
  assert.deepEqual(rows.map((r) => r.participant), ['inperson-2', 'inperson-2', 'inperson-2']);
  assert.equal(rows[1].provider, 'gemini_live');
  assert.equal(rows[1].naturalness, 3);
  assert.equal(rows[2].provider, 'human');
  assert.ok(!res.csv.includes('presentationOrder'));
});

test('a sona_responses export joins in: Exp 1 rows only, option text, stimulus paths', async () => {
  const { SONA_HEADER } = await import('../../scripts/build-exp1-results.ts');
  const sona = [
    SONA_HEADER,
    '13,fe388f72-aadd-4883-b95f-547ac8a2e0f5,0,1,gemini_tts,gemini_focus_molly_3.wav,molly,,3,2,Human,What did Molly mail?,Who mailed a melon?,,,3219,24559,2026-11-28 22:20:36+00',
    '14,fe388f72-aadd-4883-b95f-547ac8a2e0f5,1,1,human,human_focus_broad_7.wav,broad,,7,5,Human,What happened?,What happened?,,,2000,9000,2026-11-28 22:21:00+00',
    '15,fe388f72-aadd-4883-b95f-547ac8a2e0f5,2,2,hume,hume_ambiguity_x.wav,lisa_telescope,a,1,3,,,,A,A,2000,9000,2026-11-28 22:22:00+00',
  ].join('\n');
  const res = buildExp1Results([session('2')], new Set(), STIMULI, sona);
  assert.deepEqual(res.sonaParticipants, ['sona-fe388f72']);
  assert.equal(res.trials, 4);
  const rows = parseExp1Results(res.csv, STIMULI).filter((r) => r.participant === 'sona-fe388f72');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].naturalness, 2);
  assert.equal(rows[0].audioFile, 'Gemini 3.1 Flash TTS Outputs/Focus/gemini_focus_molly_3.wav');
  assert.equal(rows[0].trialNumber, 12);
  assert.equal(rows[1].questionAnswered, 'What happened?');
});
