// Server-only. The example clips shown on the experiment pages: one per model and intended
// meaning (Exp 1: focus condition; Exp 2: sentence × interpretation), take 1.

import { getManifest } from './clip-manifest.ts';
import type { Clip } from './clips.ts';
import { modelsIn, type Experiment } from './models.ts';
import { EXP1_CONDITIONS, EXP2_CONDITIONS } from './experiments.ts';

export interface ExampleClipRef {
  key: string;
  name: string;
  /** Column key → clip basename (null when the model has no such recording, or the manifest
   *  doesn't list it). Exp 1 columns are focus conditions; Exp 2 columns are
   *  `<sentence>|<variant>`, e.g. `servant_actress|a`. */
  cells: Record<string, string | null>;
}

/** The matrix's column keys for an experiment, in display order. */
export function exampleColumns(experiment: Experiment): string[] {
  return experiment === 1
    ? [...EXP1_CONDITIONS]
    : EXP2_CONDITIONS.flatMap((s) => [`${s}|a`, `${s}|b`]);
}

export function exampleClips(experiment: Experiment): ExampleClipRef[] {
  let clips: Clip[] = [];
  try {
    clips = getManifest();
  } catch {
    clips = [];
  }
  const columns = exampleColumns(experiment);
  return modelsIn(experiment).map((m) => {
    const mine = clips.filter((x) => x.experiment === experiment && x.provider === m.key);
    const cells = Object.fromEntries(
      columns.map((col) => {
        const [condition, variant] = col.split('|');
        // Take 1 where there is one, else the lowest take.
        const takes = mine
          .filter((x) => x.condition === condition && (experiment === 1 || x.variant === variant))
          .sort((a, b) => a.take - b.take);
        return [col, takes[0]?.file ?? null];
      })
    );
    return { key: m.key, name: m.name, cells };
  });
}
