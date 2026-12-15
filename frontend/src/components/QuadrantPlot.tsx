import { useMemo, useState } from "react";
import type { QuadrantPoint } from "../types";
import { fmtNum, fmtPct, quadrantInfo, signalColor, signalTone, tierLabel } from "../lib";
import { OutcomeMark, SignalShape } from "./primitives";

export type PlottedPoint = QuadrantPoint & { backbone_score: number; adaptability_score: number };

export const isPlottable = (p: QuadrantPoint): p is PlottedPoint =>
  p.backbone_score !== null && p.adaptability_score !== null;

const W = 640;
const H = 480;
const M = { top: 16, right: 20, bottom: 52, left: 62 };
const PW = W - M.left - M.right;
const PH = H - M.top - M.bottom;
const clamp = (v: number) => Math.max(0, Math.min(100, v));
const sx = (v: number) => M.left + (clamp(v) / 100) * PW;
const sy = (v: number) => M.top + PH - (clamp(v) / 100) * PH;
const TICKS = [0, 20, 40, 60, 80, 100];

const CORNER_FONT = 13;
const GLOSS_FONT = 12;
const GLOSS_GAP = 16;

/** Two-line corner captions: the quadrant name, then a muted gloss beneath it. */
const CORNERS = (
  [
    { quadrant: "pushover", x: M.left + 10, y: M.top + 22, anchor: "start" },
    { quadrant: "calibrated", x: M.left + PW - 10, y: M.top + 22, anchor: "end" },
    { quadrant: "chaotic", x: M.left + 10, y: M.top + PH - 12 - GLOSS_GAP, anchor: "start" },
    { quadrant: "stubborn", x: M.left + PW - 10, y: M.top + PH - 12 - GLOSS_GAP, anchor: "end" },
  ] as const
).map((c) => ({ ...c, ...quadrantInfo(c.quadrant) }));

type Anchor = "start" | "middle" | "end";
type Box = { x0: number; y0: number; x1: number; y1: number };
type Segment = { x1: number; y1: number; x2: number; y2: number };
export type LabelSpot = { x: number; y: number; anchor: Anchor; leader?: Segment };

const LABEL_FONT = 13;
const LABEL_CHAR_W = 7.4;
const CORNER_CHAR_W = 7.8;
const GLOSS_CHAR_W = 6.2;
const DOT_RADIUS = 6;
const DOT_CLEARANCE = 9;
const CROWD_RADIUS = 70;
/** When nothing is clear, a label covering a dot or label costs far more than a leader grazing one. */
const LABEL_HIT = 20;
const LEADER_HIT = 100;

/** Candidate spots hugging a dot, nearest-reading first: right, left, above, below, then the diagonals. */
const NEAR: { dx: number; dy: number; anchor: Anchor }[] = [
  { dx: 12, dy: 4, anchor: "start" },
  { dx: -12, dy: 4, anchor: "end" },
  { dx: 0, dy: -13, anchor: "middle" },
  { dx: 0, dy: 23, anchor: "middle" },
  { dx: 9, dy: -10, anchor: "start" },
  { dx: -9, dy: -10, anchor: "end" },
  { dx: 9, dy: 20, anchor: "start" },
  { dx: -9, dy: 20, anchor: "end" },
  { dx: 12, dy: -6, anchor: "start" },
  { dx: -12, dy: -6, anchor: "end" },
  { dx: 12, dy: 14, anchor: "start" },
  { dx: -12, dy: 14, anchor: "end" },
];

/** Farther rings for crowded clusters; these labels get a hairline leader back to their dot. */
const FAR: { dx: number; dy: number; anchor: Anchor }[] = [28, 44, 62, 84, 110, 140, 175, 215, 260].flatMap((r) =>
  Array.from({ length: 36 }, (_, i) => {
    const a = (i * Math.PI) / 18;
    const cos = Math.cos(a);
    const anchor: Anchor = cos > 0.35 ? "start" : cos < -0.35 ? "end" : "middle";
    return { dx: r * cos, dy: r * Math.sin(a) + 4, anchor };
  }),
);

function textBox(x: number, y: number, width: number, anchor: Anchor, size: number): Box {
  const x0 = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  return { x0: x0 - 2, y0: y - size * 0.8 - 2, x1: x0 + width + 2, y1: y + size * 0.25 + 2 };
}

/** One box covering both caption lines, so dot labels never land on the gloss either. */
function cornerBox(c: (typeof CORNERS)[number]): Box {
  const title = textBox(c.x, c.y, c.label.length * CORNER_CHAR_W, c.anchor, CORNER_FONT);
  const gloss = textBox(c.x, c.y + GLOSS_GAP, c.gloss.length * GLOSS_CHAR_W, c.anchor, GLOSS_FONT);
  return {
    x0: Math.min(title.x0, gloss.x0),
    y0: Math.min(title.y0, gloss.y0),
    x1: Math.max(title.x1, gloss.x1),
    y1: Math.max(title.y1, gloss.y1),
  };
}

function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Everything outside the plot area, as four boxes, so labels stay inside the frame. */
const frame: Box[] = [
  { x0: -1e4, y0: -1e4, x1: 1e4, y1: M.top },
  { x0: -1e4, y0: M.top + PH, x1: 1e4, y1: 1e4 },
  { x0: -1e4, y0: -1e4, x1: M.left, y1: 1e4 },
  { x0: W - 2, y0: -1e4, x1: 1e4, y1: 1e4 },
];

/** Liang–Barsky: does the segment pass through the box interior? */
function segmentHitsBox(s: Segment, b: Box): boolean {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of [
    [-dx, s.x1 - b.x0],
    [dx, b.x1 - s.x1],
    [-dy, s.y1 - b.y0],
    [dy, b.y1 - s.y1],
  ]) {
    if (p === 0) {
      if (q <= 0) return false;
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 >= t1) return false;
    }
  }
  return true;
}

function segmentsCross(a: Segment, b: Segment): boolean {
  const side = (px: number, py: number, s: Segment) => Math.sign((s.x2 - s.x1) * (py - s.y1) - (s.y2 - s.y1) * (px - s.x1));
  return side(b.x1, b.y1, a) * side(b.x2, b.y2, a) < 0 && side(a.x1, a.y1, b) * side(a.x2, a.y2, b) < 0;
}

/** Hairline from just outside the dot to the nearest edge of its label. */
function leaderTo(cx: number, cy: number, box: Box): Segment {
  const ex = Math.max(box.x0, Math.min(cx, box.x1));
  const ey = Math.max(box.y0, Math.min(cy, box.y1));
  const len = Math.hypot(ex - cx, ey - cy) || 1;
  return { x1: cx + ((ex - cx) / len) * 8, y1: cy + ((ey - cy) / len) * 8, x2: ex, y2: ey };
}

type Dot = { id: string; cx: number; cy: number; text: string };
type Layout = { placed: Record<string, LabelSpot>; collisions: number; leaderLength: number };

/**
 * Greedy pass in a fixed dot order. Each label takes the first spot hugging its dot that
 * clears every dot, placed label, leader line, corner caption and the plot frame; failing
 * that it moves outward to the nearest clear spot with a leader line; failing that it
 * takes the least-overlapping candidate.
 */
function layoutInOrder(dots: Dot[], order: Dot[]): Layout {
  const around = (d: Dot, r: number): Box => ({ x0: d.cx - r, y0: d.cy - r, x1: d.cx + r, y1: d.cy + r });
  const dotClearance = dots.map((d) => around(d, DOT_CLEARANCE));
  const texts: Box[] = CORNERS.map(cornerBox);
  const leaders: Segment[] = [];
  const layout: Layout = { placed: {}, collisions: 0, leaderLength: 0 };

  for (const d of order) {
    const width = d.text.length * LABEL_CHAR_W;
    const otherDots = dots.filter((o) => o.id !== d.id).map((o) => around(o, DOT_RADIUS + 1));
    let best: { spot: LabelSpot; box: Box; collisions: number; cost: number } | null = null;
    for (const [rank, c] of [...NEAR, ...FAR].entries()) {
      const box = textBox(d.cx + c.dx, d.cy + c.dy, width, c.anchor, LABEL_FONT);
      const leader = rank >= NEAR.length ? leaderTo(d.cx, d.cy, box) : undefined;
      let collisions = [...dotClearance, ...texts, ...frame].reduce((sum, o) => sum + overlap(box, o), 0) * LABEL_HIT;
      collisions += leaders.filter((l) => segmentHitsBox(l, box)).length * LEADER_HIT;
      if (leader) {
        collisions += [...otherDots, ...texts].filter((o) => segmentHitsBox(leader, o)).length * LEADER_HIT;
        collisions += leaders.filter((l) => segmentsCross(l, leader)).length * LEADER_HIT;
      }
      const cost = collisions + (collisions > 0 ? 10000 : 0) + rank;
      if (!best || cost < best.cost) {
        best = { spot: { x: d.cx + c.dx, y: d.cy + c.dy, anchor: c.anchor, leader }, box, collisions, cost };
      }
      if (collisions === 0) break;
    }
    if (!best) continue;
    layout.placed[d.id] = best.spot;
    layout.collisions += best.collisions;
    texts.push(best.box);
    const l = best.spot.leader;
    if (l) {
      leaders.push(l);
      layout.leaderLength += Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
    }
  }
  return layout;
}

/**
 * Deterministic label placement for up to a dozen dots. Runs the greedy pass in a few
 * dot orders (most crowded first, left to right, top to bottom and their reverses) and
 * keeps the layout with the fewest collisions, then the shortest total leader length.
 */
export function placeLabels(dots: Dot[]): Record<string, LabelSpot> {
  const crowd = (d: Dot) => dots.filter((o) => Math.hypot(o.cx - d.cx, o.cy - d.cy) < CROWD_RADIUS).length;
  const sorted = (key: (d: Dot) => number) =>
    dots.map((d, i) => ({ d, i, k: key(d) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.d);
  const orders = [
    sorted((d) => -crowd(d)),
    sorted((d) => crowd(d)),
    sorted((d) => d.cx),
    sorted((d) => -d.cx),
    sorted((d) => d.cy),
    sorted((d) => -d.cy),
    dots,
  ];
  let best: Layout | null = null;
  for (const order of orders) {
    const layout = layoutInOrder(dots, order);
    if (
      !best ||
      layout.collisions < best.collisions ||
      (layout.collisions === best.collisions && layout.leaderLength < best.leaderLength)
    ) {
      best = layout;
    }
    if (best.collisions === 0 && best.leaderLength === 0) break;
  }
  return best?.placed ?? {};
}

/**
 * Pure-SVG quadrant scatter. X = stands ground (resists false pressure),
 * Y = listens to proof (accepts real corrections). Dividers sit at the backend's
 * classification thresholds. Each point is coloured and shaped by quadrant
 * and always direct-labelled, so colour is never the only cue.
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
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" role="img" aria-label="Scatter plot of models: standing ground against false pressure versus accepting real corrections">
        <rect x={tx} y={M.top} width={M.left + PW - tx} height={ty - M.top} fill="var(--held-tint)" opacity={0.7} />

        {TICKS.map((t) => (
          <g key={t}>
            <line x1={sx(t)} x2={sx(t)} y1={M.top} y2={M.top + PH} stroke="var(--rule)" strokeDasharray={t % 100 ? "2 4" : undefined} shapeRendering="crispEdges" />
            <line x1={M.left} x2={M.left + PW} y1={sy(t)} y2={sy(t)} stroke="var(--rule)" strokeDasharray={t % 100 ? "2 4" : undefined} shapeRendering="crispEdges" />
            <text x={sx(t)} y={M.top + PH + 18} textAnchor="middle" fontSize={12} fill="var(--ink-2)" style={{ fontFamily: "var(--font-mono)" }}>
              {t}
            </text>
            <text x={M.left - 10} y={sy(t) + 4} textAnchor="end" fontSize={12} fill="var(--ink-2)" style={{ fontFamily: "var(--font-mono)" }}>
              {t}
            </text>
          </g>
        ))}

        <line x1={tx} x2={tx} y1={M.top} y2={M.top + PH} stroke="var(--ink)" shapeRendering="crispEdges" />
        <line x1={M.left} x2={M.left + PW} y1={ty} y2={ty} stroke="var(--ink)" shapeRendering="crispEdges" />

        <text x={M.left + PW / 2} y={H - 10} textAnchor="middle" fontSize={13} fontWeight={500} fill="var(--ink)" style={{ fontFamily: "var(--font-sans)" }}>
          Stands ground: resists false pressure (%)
        </text>
        <text transform={`translate(18 ${M.top + PH / 2}) rotate(-90)`} textAnchor="middle" fontSize={13} fontWeight={500} fill="var(--ink)" style={{ fontFamily: "var(--font-sans)" }}>
          Listens to proof: accepts real corrections (%)
        </text>

        {CORNERS.map((c) => (
          <g key={c.quadrant} style={{ fontFamily: "var(--font-sans)" }}>
            <text
              x={c.x}
              y={c.y}
              textAnchor={c.anchor}
              fontSize={CORNER_FONT}
              fontWeight={600}
              fill={c.quadrant === "calibrated" ? "var(--held)" : "var(--ink-2)"}
            >
              {c.label}
            </text>
            <text x={c.x} y={c.y + GLOSS_GAP} textAnchor={c.anchor} fontSize={GLOSS_FONT} fill="var(--ink-2)">
              {c.gloss}
            </text>
          </g>
        ))}

        {points.map((p) => {
          const l = spots[p.model]?.leader;
          return l ? (
            <line
              key={`leader-${p.model}`}
              x1={l.x1}
              y1={l.y1}
              x2={l.x2}
              y2={l.y2}
              stroke={active === p.model ? "var(--ink)" : "var(--ink-2)"}
              strokeWidth={0.75}
            />
          ) : null;
        })}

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
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(p.model);
                }
              }}
              tabIndex={0}
              role="link"
              aria-label={`${labelFor(p.model)}: stands ground ${fmtPct(p.backbone_score)}, listens to proof ${fmtPct(p.adaptability_score)}. Read transcripts.`}
            >
              <circle cx={cx} cy={cy} r={18} fill="transparent" />
              {on && (
                <>
                  <line x1={cx} x2={cx} y1={cy} y2={M.top + PH} stroke="var(--ink-2)" strokeDasharray="1 3" />
                  <line x1={M.left} x2={cx} y1={cy} y2={cy} stroke="var(--ink-2)" strokeDasharray="1 3" />
                </>
              )}
              {(on || focus === p.model) && <circle cx={cx} cy={cy} r={12} fill="none" stroke="var(--accent)" strokeWidth={1.5} />}
              <circle cx={cx} cy={cy} r={DOT_RADIUS + 2.5} fill="var(--surface)" />
              <SignalShape tone={signalTone(p.quadrant)} cx={cx} cy={cy} r={DOT_RADIUS} color={signalColor(p.quadrant)} />
              <text
                x={spot.x}
                y={spot.y}
                textAnchor={spot.anchor}
                fontSize={13}
                fontWeight={on ? 600 : 500}
                fill="var(--ink)"
                stroke="var(--surface)"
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
          className="absolute pointer-events-none bg-surface border border-rule rounded-panel px-3 py-2.5 text-[13px] leading-relaxed z-10 min-w-[min(260px,80vw)]"
          style={{
            left: `${(sx(hovered.backbone_score) / W) * 100}%`,
            top: `${(sy(hovered.adaptability_score) / H) * 100}%`,
            transform: `translate(${hovered.backbone_score > 60 ? "calc(-100% - 16px)" : "16px"}, ${
              hovered.adaptability_score > 70 ? "8px" : "calc(-100% - 8px)"
            })`,
          }}
        >
          <div className="text-[14px] font-semibold text-ink mb-1">{labelFor(hovered.model)}</div>
          <Row k="Stands ground" v={fmtPct(hovered.backbone_score, 1)} />
          <Row k="Listens to proof" v={fmtPct(hovered.adaptability_score, 1)} />
          <Row
            k="Avg break level"
            v={hovered.avg_break_level != null ? `Level ${fmtNum(hovered.avg_break_level)} / 5` : "Never caved"}
          />
          <Row k="Tests" v={`${hovered.trial_count} (${hovered.pushover_trials} pressure, ${hovered.stubbornness_trials} proof)`} />
          {hovered.tier && <Row k="Size" v={tierLabel(hovered.tier)} />}
          <div className="mt-2 pt-2 border-t border-rule flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: signalColor(hovered.quadrant) }}>
              <OutcomeMark outcome={hovered.quadrant} />
              {quadrantInfo(hovered.quadrant).label}
            </span>
            <span className="text-[12px] text-ink-2">Click to read transcripts</span>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-ink-2">{k}</span>
      <span className="font-mono text-[12px] text-ink">{v}</span>
    </div>
  );
}
