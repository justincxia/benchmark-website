'use client';

import { useState } from 'react';
import { useTheme } from '@/lib/theme';
import { MONO } from '@/lib/mono';
import { METRICS, type MetricKey, type MetricRow } from '@/lib/metrics';
import { MODEL_TYPES, modelByKey, type ModelType } from '@/lib/models';
import { axisFor, placeLabels } from '@/lib/scatter';

const W = 600;
const H = 340;
const PLOT = { x: 62, y: 16, w: W - 62 - 20, h: H - 16 - 52 };
const R = 5.5;

const TYPE_LABEL: Record<ModelType, string> = {
  TTS: 'Text-to-speech (TTS)',
  STS: 'Speech-to-speech (STS)',
  Human: 'Human',
};

/**
 * One metric against another: a labelled point per model that has both values. The axes
 * are fitted to the data rather than starting at zero, so the spread between models shows,
 * and they stay put when a model type is hidden. Colour is the model type (TTS, STS, human);
 * with `cheatSheet`, a diamond marks a model whose Exp 2 prompt carried a comma "cheat sheet". Hovering or
 * focusing a point shows its details; clicking pins them.
 */
export function ScoreScatter({
  rows,
  x,
  y,
  cheatSheet = false,
}: {
  rows: MetricRow[];
  x: MetricKey;
  y: MetricKey;
  /** Mark the models whose Exp 2 prompts had the comma cheat sheet (Exp 2 only). */
  cheatSheet?: boolean;
}) {
  const { t, isDark } = useTheme();
  const [shown, setShown] = useState<ModelType[]>([...MODEL_TYPES]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);

  const xDef = METRICS.find((m) => m.key === x)!;
  const yDef = METRICS.find((m) => m.key === y)!;
  const all = rows
    .filter((r) => r.metrics[x].value !== null && r.metrics[y].value !== null)
    .map((r) => {
      const m = modelByKey(r.key);
      return { row: r, type: m?.type ?? 'TTS', cheat: cheatSheet && !!m?.exp2CheatSheet };
    });
  if (all.length === 0) return null;

  const color: Record<ModelType, string> = {
    TTS: isDark ? '#60a5fa' : '#2563eb',
    STS: isDark ? '#fb923c' : '#ea580c',
    Human: t.fg,
  };

  const step = (kind: 'pct' | 'mean') => (kind === 'pct' ? 0.05 : 0.25);
  const tick = (kind: 'pct' | 'mean', v: number) => (kind === 'pct' ? `${Math.round(v * 100)}%` : v.toFixed(2));
  const ax = axisFor(all.map((p) => p.row.metrics[x].value as number), step(xDef.kind));
  const ay = axisFor(all.map((p) => p.row.metrics[y].value as number), step(yDef.kind));
  const px = (v: number) => PLOT.x + ((v - ax.min) / (ax.max - ax.min)) * PLOT.w;
  const py = (v: number) => PLOT.y + PLOT.h - ((v - ay.min) / (ay.max - ay.min)) * PLOT.h;

  const points = all
    .filter((p) => shown.includes(p.type))
    .map((p) => ({
      ...p,
      x: px(p.row.metrics[x].value as number),
      y: py(p.row.metrics[y].value as number),
      text: p.row.name,
    }));
  const labels = placeLabels(points, PLOT);
  const activeKey = pinned ?? hovered;
  const active = points.find((p) => p.row.key === activeKey) ?? null;
  const anyCheat = all.some((p) => p.cheat);

  const toggleType = (type: ModelType) => {
    setShown((s) => (s.includes(type) ? s.filter((v) => v !== type) : MODEL_TYPES.filter((v) => v === type || s.includes(v))));
    setPinned(null);
    setHovered(null);
  };

  const marker = (cx: number, cy: number, fill: string, cheat: boolean, r = R) =>
    cheat ? (
      <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} transform={`rotate(45 ${cx} ${cy})`} fill={fill} stroke={t.card} strokeWidth="2" />
    ) : (
      <circle cx={cx} cy={cy} r={r} fill={fill} stroke={t.card} strokeWidth="2" />
    );

  const present = MODEL_TYPES.filter((type) => all.some((p) => p.type === type));

  return (
    <figure
      data-testid="scatter"
      className="mt-4 rounded-[10px] px-[22px] py-[18px]"
      style={{ margin: '16px 0 0', maxWidth: 640, background: t.card, border: `1px solid ${t.border}`, boxShadow: t.shadow }}
    >
      <figcaption className="mb-2 text-sm font-semibold tracking-tight">
        {xDef.label} against {yDef.label.toLowerCase()}
      </figcaption>

      <div
        role="group"
        aria-label="Model types to plot"
        className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]"
        style={{ color: t.mutedFg }}
      >
        <span>Show:</span>
        {present.map((type) => (
          <label key={type} className="inline-flex cursor-pointer items-center gap-1.5" style={{ color: t.fg }}>
            <input
              type="checkbox"
              data-testid={`scatter-type-${type}`}
              checked={shown.includes(type)}
              onChange={() => toggleType(type)}
              style={{ accentColor: color[type] }}
            />
            <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color[type] }} />
            {type === 'Human' ? 'Human' : type}
          </label>
        ))}
      </div>

      <div className="relative overflow-x-auto">
        <div className="relative" style={{ minWidth: 480 }}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`${xDef.label} against ${yDef.label.toLowerCase()}, one point per model`}
            style={{ display: 'block', width: '100%', height: 'auto' }}
            onClick={() => setPinned(null)}
          >
            {ay.ticks.map((v) => (
              <g key={`y${v}`}>
                <line x1={PLOT.x} x2={PLOT.x + PLOT.w} y1={py(v)} y2={py(v)} stroke={t.border} strokeWidth="1" />
                <text x={PLOT.x - 10} y={py(v) + 4} textAnchor="end" fontSize="11" fill={t.mutedFg} style={{ fontFamily: MONO }}>
                  {tick(yDef.kind, v)}
                </text>
              </g>
            ))}
            {ax.ticks.map((v) => (
              <g key={`x${v}`}>
                <line x1={px(v)} x2={px(v)} y1={PLOT.y} y2={PLOT.y + PLOT.h} stroke={t.border} strokeWidth="1" />
                <text x={px(v)} y={PLOT.y + PLOT.h + 18} textAnchor="middle" fontSize="11" fill={t.mutedFg} style={{ fontFamily: MONO }}>
                  {tick(xDef.kind, v)}
                </text>
              </g>
            ))}
            <text x={PLOT.x + PLOT.w / 2} y={H - 8} textAnchor="middle" fontSize="12" fill={t.mutedFg}>
              {`${xDef.label}${xDef.kind === 'mean' ? ' (mean rating, 1–5)' : ''}`}
            </text>
            <text
              x={14}
              y={PLOT.y + PLOT.h / 2}
              textAnchor="middle"
              fontSize="12"
              fill={t.mutedFg}
              transform={`rotate(-90 14 ${PLOT.y + PLOT.h / 2})`}
            >
              {`${yDef.label}${yDef.kind === 'mean' ? ' (mean rating, 1–5)' : ''}`}
            </text>
            {points.map((p, i) => {
              const dim = active !== null && active.row.key !== p.row.key;
              const isActive = active?.row.key === p.row.key;
              return (
                <g
                  key={p.row.key}
                  data-testid={`scatter-point-${p.row.key}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={pinned === p.row.key}
                  aria-label={`${p.row.name}, ${p.type}${cheatSheet ? (p.cheat ? ', cheat sheet' : ', no cheat sheet') : ''}`}
                  style={{ cursor: 'pointer', outline: 'none', opacity: dim ? 0.35 : 1, transition: 'opacity 120ms' }}
                  onMouseEnter={() => setHovered(p.row.key)}
                  onMouseLeave={() => setHovered((h) => (h === p.row.key ? null : h))}
                  onFocus={() => setHovered(p.row.key)}
                  onBlur={() => setHovered((h) => (h === p.row.key ? null : h))}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPinned((k) => (k === p.row.key ? null : p.row.key));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPinned((k) => (k === p.row.key ? null : p.row.key));
                    } else if (e.key === 'Escape') setPinned(null);
                  }}
                >
                  <title>{`${p.row.name}: ${xDef.label.toLowerCase()} ${p.row.metrics[x].display}, ${yDef.label.toLowerCase()} ${p.row.metrics[y].display}`}</title>
                  {/* A larger invisible target, so small points are easy to hover and tap. */}
                  <circle cx={p.x} cy={p.y} r="13" fill="transparent" />
                  {isActive && <circle cx={p.x} cy={p.y} r="11" fill="none" stroke={color[p.type]} strokeWidth="1.5" />}
                  {marker(p.x, p.y, color[p.type], p.cheat)}
                  <text x={labels[i].x} y={labels[i].y} fontSize="11.5" fill={t.fg} fontWeight={isActive ? 600 : 400}>
                    {p.text}
                  </text>
                </g>
              );
            })}
          </svg>

          {active && (
            <div
              data-testid="scatter-tooltip"
              role="status"
              className="pointer-events-none absolute rounded-md px-3 py-2 text-[12.5px] leading-[1.45]"
              style={{
                left: `${(active.x / W) * 100}%`,
                top: `${(active.y / H) * 100}%`,
                transform: `translate(${active.x > W * 0.6 ? 'calc(-100% - 14px)' : '14px'}, ${active.y > H * 0.55 ? 'calc(-100% - 6px)' : '6px'})`,
                background: t.card,
                color: t.fg,
                border: `1px solid ${t.border}`,
                boxShadow: isDark ? '0 4px 14px rgba(0,0,0,0.5)' : '0 4px 14px rgba(0,0,0,0.12)',
                whiteSpace: 'nowrap',
                zIndex: 2,
              }}
            >
              <div className="font-semibold">{active.row.name}</div>
              <div className="flex items-center gap-1.5" style={{ color: t.mutedFg }}>
                <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: color[active.type] }} />
                {TYPE_LABEL[active.type]}
              </div>
              {cheatSheet && (
                <div style={{ color: t.mutedFg }}>
                  Cheat sheet: <span style={{ color: t.fg }}>{active.cheat ? 'yes (commas marked the pauses)' : 'no'}</span>
                </div>
              )}
              <div className="mt-1" style={{ fontFamily: MONO, fontSize: 12 }}>
                {xDef.label}: {active.row.metrics[x].display}
                <br />
                {yDef.label}: {active.row.metrics[y].display}
              </div>
            </div>
          )}
        </div>
      </div>

      <div data-testid="scatter-key" className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12px]" style={{ color: t.mutedFg }}>
        {present.map((type) => (
          <span key={type} className="inline-flex items-center gap-1.5">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <circle cx="6" cy="6" r="5" fill={color[type]} />
            </svg>
            {TYPE_LABEL[type]}
          </span>
        ))}
        {anyCheat && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
                <circle cx="6" cy="6" r="4.5" fill={t.mutedFg} />
              </svg>
              No cheat sheet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
                <rect x="2.5" y="2.5" width="7" height="7" transform="rotate(45 6 6)" fill={t.mutedFg} />
              </svg>
              Cheat sheet: commas in the prompt marked where to pause
            </span>
          </>
        )}
      </div>
      <p className="mt-1 text-[11.5px]" style={{ margin: '4px 0 0', color: t.mutedFg }}>
        Hover over or tap a point for its details; click to keep them open.
      </p>
    </figure>
  );
}
