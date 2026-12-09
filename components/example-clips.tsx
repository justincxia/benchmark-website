'use client';

import { useRef, useState } from 'react';
import { useTheme } from '@/lib/theme';
import { InfoHeading } from '@/components/info-heading';
import { stimulusUrl } from '@/lib/clips';

export interface ExampleClip {
  key: string;
  name: string;
  /** Column key → clip basename, served at /stimuli/<file>; null when there is no such clip. */
  cells: Record<string, string | null>;
}

export interface ExampleColumn {
  key: string;
  /** Short header, e.g. "Molly" or "A". */
  label: string;
  /** Longer description shown under the header, e.g. the question or the reading. */
  detail?: string;
}

/** A group of columns picked one at a time (Exp 2: one sentence's two interpretations). */
export interface ExampleGroup {
  id: string;
  label: string;
  /** Shown above the matrix when the group is picked, e.g. the sentence. */
  heading?: string;
  columns: ExampleColumn[];
}

/**
 * The example clips as a matrix: a row per model, a column per intended meaning (the focus
 * condition in Exp 1; interpretation A or B in Exp 2, one sentence at a time). Playing one clip
 * stops any other.
 */
export function ExampleClips({
  clips,
  groups,
  axisLabel,
  caption,
}: {
  clips: ExampleClip[];
  /** One group: a plain matrix. Several: a picker above it chooses which group's columns show. */
  groups: ExampleGroup[];
  /** What the columns are, e.g. "Intended focus". */
  axisLabel: string;
  caption: string;
}) {
  const { t } = useTheme();
  const [groupId, setGroupId] = useState(groups[0]?.id ?? '');
  const group = groups.find((g) => g.id === groupId) ?? groups[0];
  const container = useRef<HTMLDivElement | null>(null);
  if (!group) return null;
  const columns = group.columns;
  const grid = `minmax(170px,1.4fr) repeat(${columns.length}, minmax(${columns.length > 2 ? 76 : 150}px,1fr))`;
  const minWidth = 170 + columns.length * (columns.length > 2 ? 76 : 150) + 32;

  // Only one clip plays at a time.
  const stopOthers = (except: HTMLAudioElement) => {
    container.current?.querySelectorAll('audio').forEach((a) => {
      if (a !== except && !a.paused) a.pause();
    });
  };

  return (
    <section className="mt-10">
      <InfoHeading id="examples" title="Example clips">
        {caption}
      </InfoHeading>

      {groups.length > 1 && (
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Sentence">
          <span className="mr-1 w-[62px] text-xs font-medium" style={{ color: t.mutedFg }}>
            Sentence
          </span>
          {groups.map((g) => {
            const active = g.id === group.id;
            return (
              <button
                key={g.id}
                type="button"
                data-testid={`example-pick-${g.id}`}
                aria-pressed={active}
                onClick={() => setGroupId(g.id)}
                className="cursor-pointer rounded-md px-2.5 py-1 text-[12.5px] font-medium"
                style={{
                  fontFamily: 'inherit',
                  background: active ? t.primary : t.card,
                  color: active ? t.primaryFg : t.fg,
                  border: `1px solid ${active ? t.primary : t.border}`,
                }}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      )}
      {group.heading && (
        <p className="mb-2.5 text-[13.5px]" style={{ margin: '0 0 10px' }}>
          &ldquo;{group.heading}&rdquo;
        </p>
      )}

      <div
        ref={container}
        className="overflow-x-auto rounded-[10px]"
        style={{ background: t.card, border: `1px solid ${t.border}`, boxShadow: t.shadow }}
      >
        <div data-testid="examples-matrix" style={{ minWidth }}>
          <div
            className="grid items-end gap-x-2 px-4 py-[10px] text-xs font-medium"
            style={{ gridTemplateColumns: grid, background: t.muted, borderBottom: `1px solid ${t.border}`, color: t.mutedFg }}
          >
            <div>
              Model <span aria-hidden="true">↓</span> · {axisLabel} <span aria-hidden="true">→</span>
            </div>
            {columns.map((c) => (
              <div key={c.key} className="text-center" style={{ color: t.fg }}>
                <div>{c.label}</div>
                {c.detail && (
                  <div className="mt-0.5 text-[11px] font-normal leading-snug" style={{ color: t.mutedFg }}>
                    {c.detail}
                  </div>
                )}
              </div>
            ))}
          </div>
          {clips.map((clip) => (
            <div
              key={clip.key}
              data-testid={`example-${clip.key}`}
              className="grid items-center gap-x-2 px-4 py-2"
              style={{ gridTemplateColumns: grid, borderBottom: `1px solid ${t.border}` }}
            >
              <div className="truncate text-[13.5px] font-semibold tracking-tight">{clip.name}</div>
              {columns.map((c) => (
                <div key={c.key} className="flex justify-center">
                  <PlayCell
                    testId={`example-${clip.key}-${c.key.replace('|', '-')}`}
                    file={clip.cells[c.key] ?? null}
                    label={`${clip.name}, ${axisLabel.toLowerCase()} ${c.label}`}
                    onPlay={stopOthers}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PlayCell({
  testId,
  file,
  label,
  onPlay,
}: {
  testId: string;
  file: string | null;
  label: string;
  onPlay: (audio: HTMLAudioElement) => void;
}) {
  const { t } = useTheme();
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  if (!file) {
    return (
      <div
        data-testid={testId}
        className="flex h-8 w-8 items-center justify-center rounded-full text-xs"
        style={{ border: `1px solid ${t.border}`, color: t.mutedFg }}
        title="No recording"
        aria-label={`${label}: no recording`}
      >
        –
      </div>
    );
  }

  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (!a.paused) {
      a.pause();
      return;
    }
    if (a.ended) a.currentTime = 0;
    void a.play().catch(() => setPlaying(false));
  };

  return (
    <div data-testid={testId}>
      <audio
        ref={ref}
        src={stimulusUrl(file)}
        preload="none"
        onPlay={(e) => {
          setPlaying(true);
          onPlay(e.currentTarget);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={`Play ${label}`}
        aria-pressed={playing}
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0"
        style={{ background: t.primary, color: t.primaryFg }}
      >
        <span className="text-[11px] leading-none">{playing ? '❚❚' : '▶'}</span>
      </button>
    </div>
  );
}
