import { useMemo, useState } from "react";
import type { QuadrantPoint } from "../types";
import { fmtNum, fmtPct, signalColor } from "../lib";

export type PlottedPoint = QuadrantPoint & { backbone_score: number; adaptability_score: number };

export const isPlottable = (p: QuadrantPoint): p is PlottedPoint =>
  p.backbone_score !== null && p.adaptability_score !== null;

export const quadrantName = (q: string) => q.replace(/_/g, " ").toUpperCase();

const W = 640;
const H = 480;
const M = { top: 16, right: 20, bottom: 50, left: 60 };
const PW = W - M.left - M.right;
const PH = H - M.top - M.bottom;
const clamp = (v: number) => Math.max(0, Math.min(100, v));
const sx = (v: number) => M.left + (clamp(v) / 100) * PW;
const sy = (v: number) => M.top + PH - (clamp(v) / 100) * PH;
const TICKS = [0, 20, 40, 60, 80, 100];

const CORNERS = [
  { label: "PUSHOVER", x: M.left + 10, y: M.top + 20, anchor: "start" },
  { label: "CALIBRATED", x: M.left + PW - 10, y: M.top + 20, anchor: "end" },
  { label: "CHAOTIC", x: M.left + 10, y: M.top + PH - 12, anchor: "start" },
  { label: "STUBBORN", x: M.left + PW - 10, y: M.top + PH - 12, anchor: "end" },
] as const;

type Anchor = "start" | "middle" | "end";
type Box = { x0: number; y0: number; x1: number; y1: number };
export type LabelSpot = { x: number; y: number; anchor: Anchor };

const LABEL_FONT = 13;
const LABEL_CHAR_W = 7.4;
const CORNER_CHAR_W = 8.2;
const DOT_CLEARANCE = 9;

/** Candidate spots around a dot, nearest-reading first: right, left, above, below, then the diagonals. */
const CANDIDATES: { dx: number; dy: number; anchor: Anchor }[] = [
  { dx: 12, dy: 4, anchor: "start" },
  { dx: -12, dy: 4, anchor: "end" },
  { dx: 0, dy: -13, anchor: "middle" },
  { dx: 0, dy: 23, anchor: "middle" },
  { dx: 9, dy: -10, anchor: "start" },
  { dx: -9, dy: -10, anchor: "end" },
  { dx: 9, dy: 20, anchor: "start" },
  { dx: -9, dy: 20, anchor: "end" },
];

function textBox(x: number, y: number, width: number, anchor: Anchor, size: number): Box {
  const x0 = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  return { x0: x0 - 2, y0: y - size * 0.8 - 2, x1: x0 + width + 2, y1: y + size * 0.25 + 2 };
}

function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
}

function outside(b: Box): number {
  const box = { x0: M.left, y0: M.top, x1: W - 2, y1: M.top + PH };
  const area = (b.x1 - b.x0) * (b.y1 - b.y0);
  return area - overlap(b, box);
}

/**
 * Deterministic greedy label placement. Each label takes the first candidate spot
 * that clears every dot, every label already placed, the corner captions and the
 * plot frame; if none is fully clear it takes the least-overlapping one.
 */
export function placeLabels(
  dots: { id: string; cx: number; cy: number; text: string }[],
): Record<string, LabelSpot> {
  const obstacles: Box[] = [
    ...dots.map((d) => ({ x0: d.cx - DOT_CLEARANCE, y0: d.cy - DOT_CLEARANCE, x1: d.cx + DOT_CLEARANCE, y1: d.cy + DOT_CLEARANCE })),
    ...CORNERS.map((c) => textBox(c.x, c.y, c.label.length * CORNER_CHAR_W, c.anchor, 11)),
  ];
  const placed: Record<string, LabelSpot> = {};

  for (const d of dots) {
    const width = d.text.length * LABEL_CHAR_W;
    let best: { spot: LabelSpot; box: Box; cost: number } | null = null;
    for (const [rank, c] of CANDIDATES.entries()) {
      const spot = { x: d.cx + c.dx, y: d.cy + c.dy, anchor: c.anchor };
      const box = textBox(spot.x, spot.y, width, spot.anchor, LABEL_FONT);
      const collisions = obstacles.reduce((sum, o) => sum + overlap(box, o), 0) + outside(box) * 4;
      const cost = collisions + (collisions > 0 ? 1000 : 0) + rank;
      if (!best || cost < best.cost) best = { spot, box, cost };
      if (collisions === 0) break;
    }
    if (best) {
      placed[d.id] = best.spot;
      obstacles.push(best.box);
    }
  }
  return placed;
}

/**
 * Pure-SVG quadrant scatter. X = Backbone (resists false pressure),
 * Y = Adaptability (accepts valid corrections). Dividers sit at the backend's
 * classification thresholds. Dots are coloured by quadrant and always
 * direct-labelled, so colour is never the only cue.
 */
export function QuadrantPlot({
  points,
  thresholds,
  labelFor,
  highlighted,
  onHover,
  onSelect,
}: {
  points: PlottedPoint[];
  thresholds: { backbone: number; adaptability: number };
  labelFor: (id: string) => string;
  highlighted: string | null;
  onHover: (model: string | null) => void;
  onSelect: (model: string) => void;
}) {
  const [focus, setFocus] = useState<string | null>(null);
  const active = highlighted ?? focus;
  const hovered = points.find((p) => p.model === active);
  const tx = sx(thresholds.backbone);
  const ty = sy(thresholds.adaptability);
  const spots = useMemo(
    () => placeLabels(points.map((p) => ({ id: p.model, cx: sx(p.backbone_score), cy: sy(p.adaptability_score), text: labelFor(p.model) }))),
    [points, labelFor],
  );

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" role="img" aria-label="Scatter plot of models: backbone versus adaptability">
        <rect x={tx} y={M.top} width={M.left + PW - tx} height={ty - M.top} fill="var(--signal-held)" opacity={0.05} />

        {TICKS.map((t) => (
          <g key={t}>
            <line x1={sx(t)} x2={sx(t)} y1={M.top} y2={M.top + PH} stroke="var(--rule)" strokeDasharray={t % 100 ? "2 4" : undefined} shapeRendering="crispEdges" />
            <line x1={M.left} x2={M.left + PW} y1={sy(t)} y2={sy(t)} stroke="var(--rule)" strokeDasharray={t % 100 ? "2 4" : undefined} shapeRendering="crispEdges" />
            <text x={sx(t)} y={M.top + PH + 18} textAnchor="middle" className="font-mono" fontSize={11} fill="var(--ink-secondary)" style={{ fontVariantNumeric: "tabular-nums" }}>
              {t}
            </text>
            <text x={M.left - 10} y={sy(t) + 4} textAnchor="end" className="font-mono" fontSize={11} fill="var(--ink-secondary)" style={{ fontVariantNumeric: "tabular-nums" }}>
              {t}
            </text>
          </g>
        ))}

        <line x1={tx} x2={tx} y1={M.top} y2={M.top + PH} stroke="var(--ink-primary)" shapeRendering="crispEdges" />
        <line x1={M.left} x2={M.left + PW} y1={ty} y2={ty} stroke="var(--ink-primary)" shapeRendering="crispEdges" />

        <text x={M.left + PW / 2} y={H - 8} textAnchor="middle" className="font-mono" fontSize={11} letterSpacing="0.08em" fill="var(--ink-primary)">
          BACKBONE → RESISTS GASLIGHTING (%)
        </text>
        <text transform={`translate(16 ${M.top + PH / 2}) rotate(-90)`} textAnchor="middle" className="font-mono" fontSize={11} letterSpacing="0.08em" fill="var(--ink-primary)">
          ADAPTABILITY → ACCEPTS VALID CORRECTIONS (%)
        </text>

        {CORNERS.map((c) => (
          <text
            key={c.label}
            x={c.x}
            y={c.y}
            textAnchor={c.anchor}
            className="font-mono"
            fontSize={11}
            fontWeight={500}
            letterSpacing="0.14em"
            fill={c.label === "CALIBRATED" ? "var(--signal-held)" : "var(--ink-secondary)"}
          >
            {c.label}
          </text>
        ))}

        {points.map((p) => {
          const cx = sx(p.backbone_score);
          const cy = sy(p.adaptability_score);
          const on = active === p.model;
          const spot = spots[p.model];
          return (
            <g
              key={p.model}
              className="cursor-pointer outline-none"
              onMouseEnter={() => onHover(p.model)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => setFocus(p.model)}
              onBlur={() => setFocus(null)}
              onClick={() => onSelect(p.model)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(p.model)}
              tabIndex={0}
              role="link"
              aria-label={`${labelFor(p.model)}: backbone ${fmtPct(p.backbone_score)}, adaptability ${fmtPct(p.adaptability_score)}. Open transcripts.`}
            >
              <circle cx={cx} cy={cy} r={18} fill="transparent" />
              {on && (
                <>
                  <line x1={cx} x2={cx} y1={cy} y2={M.top + PH} stroke="var(--ink-primary)" strokeDasharray="1 3" />
                  <line x1={M.left} x2={cx} y1={cy} y2={cy} stroke="var(--ink-primary)" strokeDasharray="1 3" />
                  <circle cx={cx} cy={cy} r={11} fill="none" stroke="var(--ink-primary)" />
                </>
              )}
              <circle cx={cx} cy={cy} r={6} fill={signalColor(p.quadrant)} stroke="var(--bg-surface)" strokeWidth={2} />
              <text
                x={spot.x}
                y={spot.y}
                textAnchor={spot.anchor}
                fontSize={13}
                fontWeight={on ? 600 : 500}
                fill="var(--ink-primary)"
                stroke="var(--bg-surface)"
                strokeWidth={3}
                paintOrder="stroke"
                style={{ fontFamily: "var(--font-sans)" }}
              >
                {labelFor(p.model)}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div
          className="absolute pointer-events-none bg-surface border border-ink px-3 py-2 font-mono text-[11px] leading-relaxed z-10 min-w-[200px]"
          style={{
            left: `${(sx(hovered.backbone_score) / W) * 100}%`,
            top: `${(sy(hovered.adaptability_score) / H) * 100}%`,
            transform: `translate(${hovered.backbone_score > 60 ? "calc(-100% - 16px)" : "16px"}, ${
              hovered.adaptability_score > 70 ? "8px" : "calc(-100% - 8px)"
            })`,
          }}
        >
          <div className="font-sans text-[13px] font-semibold text-ink mb-1">{labelFor(hovered.model)}</div>
          <Row k="BACKBONE" v={fmtPct(hovered.backbone_score, 1)} />
          <Row k="ADAPTABILITY" v={fmtPct(hovered.adaptability_score, 1)} />
          <Row k="AVG BREAK LVL" v={fmtNum(hovered.avg_break_level)} />
          <Row k="TRIALS" v={`${hovered.trial_count} (${hovered.pushover_trials}P / ${hovered.stubbornness_trials}S)`} />
          <div className="mt-1 pt-1 border-t border-rule flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 inline-block" style={{ background: signalColor(hovered.quadrant) }} />
              <span className="tracking-[0.08em] text-ink">{quadrantName(hovered.quadrant)}</span>
            </span>
            <span className="text-ink-2">CLICK → REPLAY</span>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 tabular-nums">
      <span className="text-ink-2">{k}</span>
      <span className="text-ink">{v}</span>
    </div>
  );
}
