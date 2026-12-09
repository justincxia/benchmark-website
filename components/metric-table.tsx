'use client';

import { useState, type ReactNode } from 'react';
import { useTheme } from '@/lib/theme';
import { MONO } from '@/lib/mono';
import { METRICS, defaultSortKey, sortRows, type MetricKey, type MetricRow } from '@/lib/metrics';

/** Rows shown before the table is expanded. */
export const COLLAPSED_ROWS = 3;

/**
 * The leaderboard's results table: one row per model, one column per metric. Each metric
 * header sorts descending by it. It opens sorted by the first column that has data, showing
 * the top COLLAPSED_ROWS; the arrow at the bottom expands it to every row and back.
 */
export function MetricTable({
  rows,
  columns,
  headerExtras,
  testId,
  nameLabel = 'Model',
  marked,
}: {
  /** Row keys that get an asterisk after their name (explained in a note under the table). */
  marked?: ReadonlySet<string>;
  /** Header of the first column. */
  nameLabel?: string;
  rows: MetricRow[];
  columns: MetricKey[];
  /** A control shown beside a column's label (for example a filter for that column). */
  headerExtras?: Partial<Record<MetricKey, ReactNode>>;
  testId: string;
}) {
  const { t } = useTheme();
  const [sortKey, setSortKey] = useState<MetricKey>(() => defaultSortKey(rows, columns));
  const [expanded, setExpanded] = useState(false);
  const sorted = sortRows(rows, sortKey);
  const collapsible = sorted.length > COLLAPSED_ROWS;
  const shown = expanded || !collapsible ? sorted : sorted.slice(0, COLLAPSED_ROWS);
  const grid = `minmax(190px,1.6fr) repeat(${columns.length}, minmax(${headerExtras ? 150 : 120}px,1fr))`;
  const minWidth = 190 + columns.length * (headerExtras ? 150 : 120) + 44;

  return (
    <div
      className="overflow-x-auto rounded-[10px]"
      style={{ background: t.card, border: `1px solid ${t.border}`, boxShadow: t.shadow }}
    >
      <div data-testid={testId} style={{ minWidth }}>
        <div
          className="grid items-center px-[22px] py-[11px] text-xs font-medium"
          style={{ gridTemplateColumns: grid, background: t.muted, borderBottom: `1px solid ${t.border}`, color: t.mutedFg }}
        >
          <div>{nameLabel}</div>
          {columns.map((key) => {
            const label = METRICS.find((m) => m.key === key)!.label;
            const active = sortKey === key;
            const sort = (
              <button
                type="button"
                data-testid={`sort-${key}`}
                aria-pressed={active}
                onClick={() => setSortKey(key)}
                className="cursor-pointer border-0 bg-transparent p-0 text-right text-xs font-medium"
                style={{ color: active ? t.fg : t.mutedFg, fontFamily: 'inherit' }}
              >
                {label}
                <span className="ml-1" style={{ visibility: active ? 'visible' : 'hidden' }}>
                  ↓
                </span>
              </button>
            );
            return (
              <div key={key} className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
                {sort}
                {headerExtras?.[key]}
              </div>
            );
          })}
        </div>

        {shown.map((r) => (
          <Row key={r.key} row={r} grid={grid} columns={columns} testId={testId} marked={marked?.has(r.key) ?? false} />
        ))}
      </div>
      {collapsible && (
        <button
          type="button"
          data-testid={`${testId}-expand`}
          aria-expanded={expanded}
          onClick={() => setExpanded((e) => !e)}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-0 py-2.5 text-[12.5px] font-medium"
          style={{ fontFamily: 'inherit', background: 'transparent', color: t.mutedFg, position: 'sticky', left: 0 }}
        >
          {expanded ? `Show top ${COLLAPSED_ROWS}` : `Show all ${sorted.length}`}
          <span
            aria-hidden="true"
            style={{ display: 'inline-block', transition: 'transform 150ms', transform: expanded ? 'rotate(180deg)' : 'none' }}
          >
            ▾
          </span>
        </button>
      )}
    </div>
  );
}

function Row({
  row,
  grid,
  columns,
  testId,
  marked,
}: {
  row: MetricRow;
  grid: string;
  columns: MetricKey[];
  testId: string;
  marked: boolean;
}) {
  const { t } = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <div
      data-testid={`${testId}-row-${row.key}`}
      className="grid items-center px-[22px] py-3.5"
      style={{ gridTemplateColumns: grid, borderBottom: `1px solid ${t.border}`, background: hovered ? t.muted : 'transparent' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="truncate text-[13.5px] font-semibold tracking-tight">
        {row.name}
        {marked && (
          <span data-testid={`${testId}-${row.key}-marked`} title="Had a cheat sheet (see the note below the table)">
            *
          </span>
        )}
      </div>
      {columns.map((key) => (
        <div
          key={key}
          data-testid={`${testId}-${row.key}-${key}`}
          className="text-right text-[13.5px] font-semibold"
          style={{ fontFamily: MONO, color: row.metrics[key].value === null ? t.mutedFg : t.fg }}
        >
          {row.metrics[key].display}
        </div>
      ))}
    </div>
  );
}
