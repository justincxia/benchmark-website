'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useTheme } from '@/lib/theme';
import {
  hasData,
  metricsFor,
  withFocusConditions,
  withInterpSentences,
  type CountsByCondition,
  type MetricRow,
  type View,
} from '@/lib/metrics';
import type { ListenerResults } from '@/lib/perception';
import type { Exp2InterpBySentence } from '@/lib/db/types';
import { SentenceFilter } from '@/components/sentence-filter';
import {
  EXP1_CONDITIONS,
  EXP1_SENTENCE,
  HUMAN_AI_OPTIONS,
  HUMAN_AI_PROMPT,
  INTENDED_QUESTION,
  INTERPRETATION_PROMPT,
  NATURALNESS_OPTIONS,
  NATURALNESS_PROMPT,
  QUESTION_OPTIONS,
  QUESTION_PROMPT,
  type Exp2Sentence,
} from '@/lib/experiments';
import { MetricTable } from '@/components/metric-table';
import { InfoHeading } from '@/components/info-heading';
import { ScoreCharts } from '@/components/score-charts';
import { ScoreScatter } from '@/components/score-scatter';
import { MODELS } from '@/lib/models';
import { PlotGallery } from '@/components/plot-gallery';
import { ExampleClips, type ExampleClip } from '@/components/example-clips';

/** Exp 1 focus conditions for the focus-accuracy filter, in the survey's question order. */
const FOCUS_ITEMS = QUESTION_OPTIONS.map((q) => {
  const condition = EXP1_CONDITIONS.find((c) => INTENDED_QUESTION[c] === q)!;
  return { condition, text: `${condition === 'broad' ? 'Broad' : `“${condition}”`}: ${q}` };
});

/** Short names for the Exp 2 sentences, as in the acoustic-plot picker. */
const SENTENCE_LABELS: Record<string, string> = {
  servant_actress: 'Servant of the actress',
  lisa_telescope: 'Lisa and the telescope',
  mirror_hallway: 'Mirror in the hallway',
  old_men_women: 'Old men and women',
  knife_towel_box: 'Knife, towel and box',
};

/** Exp 2 models whose prompts had the comma cheat sheet, marked with * in the table. */
const CHEAT_SHEET_MODELS: ReadonlySet<string> = new Set(MODELS.filter((m) => m.exp2CheatSheet).map((m) => m.key));

const EXPERIMENTS: Array<{ id: View; title: string }> = [
  { id: 1, title: 'Experiment 1: Focus' },
  { id: 2, title: 'Experiment 2: Ambiguity' },
  { id: 'listeners', title: 'Models as listeners' },
];

/**
 * The leaderboard, one experiment at a time. The switch at the top picks the experiment;
 * below it are that experiment's results table, charts, acoustic plots and example clips.
 * Every description sits behind the (i) next to its heading.
 */
export function LeaderboardPage({
  experiment,
  rows: allRows,
  listenerCounts,
  interpBySentence,
  focusByCondition,
  sentences,
  examples,
}: {
  experiment: View;
  rows: MetricRow[];
  /** Trial, run and recording counts behind the model-listener view. */
  listenerCounts?: ListenerResults['counts'];
  /** Exp 2 interpretation counts per model and sentence, for the sentence filter. */
  interpBySentence: Exp2InterpBySentence;
  /** Exp 1 focus counts per model and focus condition, for the condition filter. */
  focusByCondition: CountsByCondition;
  /** The Experiment 2 sentences, shown in its description. */
  sentences: Exp2Sentence[];
  examples: ExampleClip[];
}) {
  const { t } = useTheme();
  const columns = metricsFor(experiment);
  // Experiment 2: the sentences that count towards interpretation accuracy. All of them to start.
  const [counted, setCounted] = useState<string[]>(() => sentences.map((s) => s.condition));
  const filtering = experiment === 2 && counted.length < sentences.length;
  // Experiment 1: the focus conditions that count towards focus accuracy. All of them to start.
  const [focusCounted, setFocusCounted] = useState<string[]>(() => FOCUS_ITEMS.map((c) => c.condition));
  const focusFiltering = experiment === 1 && focusCounted.length < FOCUS_ITEMS.length;
  const rows = filtering
    ? withInterpSentences(allRows, interpBySentence, counted)
    : focusFiltering
      ? withFocusConditions(allRows, focusByCondition, focusCounted)
      : allRows;
  const anyData = columns.some((key) => hasData(rows, key));
  const title = EXPERIMENTS.find((e) => e.id === experiment)!.title;

  return (
    <>
      <InfoHeading id="leaderboard" title="Leaderboard" level="h1">
        Models as speakers: the speech models&apos; recordings rated by human listeners in two perception
        surveys, one experiment at a time. Models as listeners: the speech models themselves listening to human
        recordings. Click a column header to sort by it. Each table shows the top
        three; the arrow under it shows the rest. — means the model has no data for that column yet.
      </InfoHeading>

      {/* Two levels: models as speakers (the two survey experiments) or models as listeners. */}
      <div className="mb-8 flex flex-col items-start gap-2">
        <Segmented label="Leaderboard">
          <SegmentLink
            href={experiment === 'listeners' ? '/leaderboard?exp=1' : `/leaderboard?exp=${experiment}`}
            testId="view-switch-speakers"
            active={experiment !== 'listeners'}
          >
            Models as speakers
          </SegmentLink>
          <SegmentLink href="/leaderboard?exp=listeners" testId="exp-switch-listeners" active={experiment === 'listeners'}>
            Models as listeners
          </SegmentLink>
        </Segmented>
        {experiment !== 'listeners' && (
          <Segmented label="Experiment" small>
            {EXPERIMENTS.filter((e) => e.id !== 'listeners').map((e) => (
              <SegmentLink
                key={e.id}
                href={`/leaderboard?exp=${e.id}`}
                testId={`exp-switch-${e.id}`}
                active={e.id === experiment}
                small
              >
                {e.title}
              </SegmentLink>
            ))}
          </Segmented>
        )}
      </div>

      {/* Keyed by experiment so the sort, the open descriptions and the picked plot reset. */}
      <div key={experiment}>
        {experiment === 'listeners' ? (
          <ListenerView rows={rows} counts={listenerCounts} sentences={sentences} />
        ) : (
        <>
        <section>
          <InfoHeading id="experiment" title={title}>
            {experiment === 1 ? <Exp1Description /> : <Exp2Description sentences={sentences} />}
          </InfoHeading>
          <MetricTable
            rows={rows}
            columns={columns}
            testId="lb"
            headerExtras={
              experiment === 2
                ? { exp2Interp: <SentenceFilter sentences={sentences} counted={counted} onChange={setCounted} /> }
                : experiment === 1
                  ? {
                      exp1Focus: (
                        <SentenceFilter
                          sentences={FOCUS_ITEMS}
                          counted={focusCounted}
                          onChange={setFocusCounted}
                          noun="condition"
                          testIdPrefix="focus"
                        />
                      ),
                    }
                  : undefined
            }
            marked={experiment === 2 ? CHEAT_SHEET_MODELS : undefined}
          />
          {experiment === 2 && (
            <p data-testid="cheat-sheet-note" className="text-[12.5px]" style={{ margin: '8px 0 0', color: t.mutedFg }}>
              * These models had a cheat sheet: commas in the prompt marked where to pause
            </p>
          )}
          {!anyData && (
            <p data-testid="no-data" className="text-[13.5px]" style={{ margin: '12px 0 0', color: t.mutedFg }}>
              This experiment has no results yet.
            </p>
          )}
        </section>

        {anyData && (
          <section className="mt-10">
            <InfoHeading id="charts" title="Charts">
              The same numbers as the table, one chart per column, with the models ordered from highest to
              lowest. Percentages are drawn on a 0–100% scale and naturalness on the 1–5 rating scale.
              {experiment === 1 &&
                ' The Conditions menu beside the Focus accuracy column picks which focus conditions count towards accuracy, in the table and in these charts; naturalness and judged human always use all five.'}
              {experiment === 1 &&
                ' The last chart plots each model’s naturalness against its focus accuracy; its axes are fitted to the data and do not start at zero. Colour shows whether a model is text-to-speech (TTS) or speech-to-speech (STS), the checkboxes above it hide or show each type, and hovering over or clicking a point shows its details.'}
              {experiment === 2 &&
                ' The Sentences menu beside the Interpretation accuracy column picks which sentences count towards accuracy, in the table and in these charts; naturalness always uses all five. The last chart plots each model’s naturalness against its interpretation accuracy; its axes are fitted to the data and do not start at zero. Colour shows whether a model is text-to-speech (TTS) or speech-to-speech (STS), a diamond marks the models whose prompts had commas marking where to pause (ElevenLabs, Hume and Grok TTS), the checkboxes above it hide or show each type, and hovering over or clicking a point shows its details.'}
            </InfoHeading>
            <ScoreCharts rows={rows} columns={columns} />
            {experiment === 1 ? (
              <ScoreScatter rows={rows} x="exp1Nat" y="exp1Focus" />
            ) : (
              <ScoreScatter rows={rows} x="exp2Nat" y="exp2Interp" cheatSheet />
            )}
          </section>
        )}

        <section className="mt-10">
          <InfoHeading id="plots" title="Acoustic plots">
            {experiment === 1 ? (
              <>
                Measured from each model&apos;s recordings of &ldquo;{EXP1_SENTENCE}&rdquo;, not from the survey. For
                each word, the three panels show its duration relative to &ldquo;melon&rdquo;, its highest pitch and
                its mean intensity (both as z-scores), with one line per focus condition. A word that carries
                focus should stand out in the line for its own condition.
              </>
            ) : (
              <>
                Measured from each model&apos;s recordings, not from the survey. For each word of the sentence,
                the four panels show its duration relative to the last word, its highest pitch and its mean
                intensity (both as z-scores), and the pause after it, with one line per reading (meaning A and
                meaning B, each averaged over the recordings). The dotted line marks the possible break: where the
                two readings differ, the lines should pull apart around it.
              </>
            )}
          </InfoHeading>
          <PlotGallery experiment={experiment} />
        </section>

        {experiment === 1 ? (
          <ExampleClips
            clips={examples}
            axisLabel="Intended focus"
            groups={[
              {
                id: 'focus',
                label: 'Focus',
                columns: EXP1_CONDITIONS.map((c) => ({
                  key: c,
                  label: c === 'broad' ? 'Broad' : c === 'a' ? '“a”' : c[0].toUpperCase() + c.slice(1),
                  detail: INTENDED_QUESTION[c],
                })),
              },
            ]}
            caption={`Take 1 of “${EXP1_SENTENCE}” for each model (down) in each intended focus condition (across); the question under each condition is the one it answers. The human speaker did not record the “a” condition.`}
          />
        ) : (
          <ExampleClips
            clips={examples}
            axisLabel="Intended interpretation"
            groups={sentences.map((s) => ({
              id: s.condition,
              label: SENTENCE_LABELS[s.condition] ?? s.text,
              heading: s.text,
              columns: [
                { key: `${s.condition}|a`, label: 'A', detail: s.optionA },
                { key: `${s.condition}|b`, label: 'B', detail: s.optionB },
              ],
            }))}
            caption="Take 1 of the picked sentence for each model (down), spoken to convey interpretation A or B (across)."
          />
        )}
        </>
        )}
      </div>
    </>
  );
}

/** A row of mutually exclusive links in a muted track, the active one raised. */
function Segmented({ label, small, children }: { label: string; small?: boolean; children: ReactNode }) {
  const { t } = useTheme();
  return (
    <div
      className={`inline-flex max-w-full gap-1 overflow-x-auto rounded-lg ${small ? 'p-[3px]' : 'p-1'}`}
      style={{ background: t.muted }}
      role="group"
      aria-label={label}
    >
      {children}
    </div>
  );
}

function SegmentLink({
  href,
  testId,
  active,
  small,
  children,
}: {
  href: string;
  testId: string;
  active: boolean;
  small?: boolean;
  children: ReactNode;
}) {
  const { t } = useTheme();
  return (
    <Link
      href={href}
      scroll={false}
      data-testid={testId}
      aria-current={active ? 'page' : undefined}
      className={`whitespace-nowrap rounded-md font-medium no-underline ${small ? 'px-3 py-1 text-[12.5px]' : 'px-3.5 py-1.5 text-[13px]'}`}
      style={{
        background: active ? t.card : 'transparent',
        color: active ? t.fg : t.mutedFg,
        boxShadow: active ? t.shadow : 'none',
      }}
    >
      {children}
    </Link>
  );
}

function Exp1Description() {
  return (
    <>
      <p style={{ margin: '0 0 10px' }}>
        A human perception survey on prosodic focus. Every model said the sentence &ldquo;{EXP1_SENTENCE}&rdquo; in
        five focus conditions ({EXP1_CONDITIONS.join(', ')}), with five takes per model per condition. The human
        speaker recorded four of them (no &ldquo;a&rdquo;), with ten takes each.
      </p>
      <p style={{ margin: '0 0 6px' }}>After each recording, listeners answered three required questions, in this order:</p>
      <ol className="list-decimal pl-5" style={{ margin: '0 0 10px' }}>
        <li>
          {NATURALNESS_PROMPT} {NATURALNESS_OPTIONS[0]} … {NATURALNESS_OPTIONS[4]}.
        </li>
        <li>
          {HUMAN_AI_PROMPT} {HUMAN_AI_OPTIONS.join(' / ')}.
        </li>
        <li>
          {QUESTION_PROMPT}{' '}
          {(['molly', 'mailed', 'a', 'melon', 'broad'] as const).map((c, i) => (
            <span key={c}>
              {i > 0 && ', '}&ldquo;{INTENDED_QUESTION[c]}&rdquo; ({c})
            </span>
          ))}
          .
        </li>
      </ol>
      <p style={{ margin: 0 }}>
        Focus accuracy is the share of trials where the chosen question is the one the condition answers. Judged
        human is the share of trials where the listener answered Human. Attention-check trials are excluded.
      </p>
      <p style={{ margin: '10px 0 0' }}>
        These results pool 45 listeners: 10 in in-person lab sessions, each hearing a sample of the recordings, and 35
        in the online SONA survey, each hearing every model in every focus condition once. Ten more SONA listeners
        were left out for giving the same answer to the question on 86–100% of their trials. Each AI model has about
        185 rated trials; Grok TTS, which the SONA survey dropped partway through, has 133, and the human recordings
        have about 80.
      </p>
    </>
  );
}

function Exp2Description({ sentences }: { sentences: Exp2Sentence[] }) {
  const { t } = useTheme();
  return (
    <>
      <p style={{ margin: '0 0 10px' }}>
        A human perception survey on syntactic ambiguity. Five ambiguous sentences, each with two interpretations,
        A and B. Before each sentence&apos;s recordings, listeners were shown the sentence and its two
        interpretations.
      </p>
      <p style={{ margin: '0 0 6px' }}>After each recording, they answered two required questions, in this order:</p>
      <ol className="list-decimal pl-5" style={{ margin: '0 0 10px' }}>
        <li>{INTERPRETATION_PROMPT} A / B.</li>
        <li>
          {NATURALNESS_PROMPT} {NATURALNESS_OPTIONS[0]} … {NATURALNESS_OPTIONS[4]}.
        </li>
      </ol>
      <p style={{ margin: '0 0 12px' }}>
        There was no human-or-AI question. Interpretation accuracy is the share of trials where the chosen
        interpretation is the one the recording was made to convey. Attention-check trials are excluded.
      </p>
      <div data-testid="exp2-sentences">
        {sentences.map((s) => (
          <div key={s.condition} className="py-2 text-[13px] leading-[1.55]" style={{ borderTop: `1px solid ${t.border}` }}>
            <div className="font-semibold" style={{ color: t.fg }}>
              {s.text}
            </div>
            <div>A: {s.optionA}</div>
            <div>B: {s.optionB}</div>
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * The models as listeners: each speech model hears the human recordings and answers the same
 * question the human survey asks. Ranked by accuracy; there are no plots or clips here.
 */
function ListenerView({
  rows,
  counts,
  sentences,
}: {
  rows: MetricRow[];
  counts?: ListenerResults['counts'];
  sentences: Exp2Sentence[];
}) {
  const { t } = useTheme();
  const columns = metricsFor('listeners');
  // A model listener's counts (every model heard the whole set), and the human listeners'.
  const firstModel = (e: '1' | '2') =>
    counts ? Object.entries(counts[e]).find(([k]) => k !== 'human')?.[1] : undefined;
  const c1 = firstModel('1');
  const c2 = firstModel('2');
  const h1 = counts?.['1'].human;
  return (
    <>
      <section>
        <InfoHeading id="experiment" title="Models as listeners">
          <p style={{ margin: '0 0 10px' }}>
            The same two tasks, turned around: each speech model listens to recordings made by human speakers and
            answers the question the listeners in the surveys answered. Higher means the model hears more of the
            meaning that prosody carries.
          </p>
          <p style={{ margin: '0 0 10px' }}>
            <strong>Focus accuracy</strong> (Experiment 1 task): {c1 ? `${c1.recordings} human recordings` : 'human recordings'}{' '}
            of &ldquo;{EXP1_SENTENCE}&rdquo; in four conditions (broad, molly, mailed, melon); the model says which
            question the sentence answers. Chance is 25%. The human listeners are the Experiment 1 survey
            listeners who heard these same recordings{h1 ? ` (${h1.n} trials from ${h1.runs} listeners, each hearing at most one recording per condition)` : ''};
            they chose among five questions, so their extra option (&ldquo;How many melons did Molly mail?&rdquo;)
            counts as wrong.
          </p>
          <p style={{ margin: '0 0 10px' }}>
            <strong>Interpretation accuracy</strong> (Experiment 2 task):{' '}
            {c2 ? `${c2.recordings} human recordings` : 'human recordings'} of the {sentences.length} ambiguous
            sentences, each spoken to convey reading A or B; the model picks the intended reading. Chance is 50%.
            Human listeners heard the same recordings and are shown for comparison.
          </p>
          <p style={{ margin: 0 }}>
            Each model ran the whole set {c1?.runs ?? c2?.runs ?? 10} times (each Experiment 2 human listener heard it once); accuracy pools
            all runs, with the options in their original order. A score near chance often means the model gave
            nearly the same answer to every recording.
          </p>
        </InfoHeading>
        <MetricTable rows={rows} columns={columns} testId="lb" nameLabel="Listener" />
      </section>
      <section className="mt-10">
        <InfoHeading id="charts" title="Charts">
          The same numbers as the table, one chart per task, with the listeners ordered from highest to lowest on a
          0–100% scale. The dashed line marks chance: 25% for focus (four questions), 50% for interpretation (two
          readings).
        </InfoHeading>
        <ScoreCharts rows={rows} columns={columns} />
      </section>
      <p className="mt-4 text-[12.5px]" style={{ color: t.mutedFg }}>
        Listener models are the speech-to-speech and audio-input models we could query; they are not the same list as
        the speakers in Experiments 1 and 2.
      </p>
    </>
  );
}
