import { useMemo, useState } from "react";
import { api } from "../api";
import { isPlottable, QuadrantPlot, quadrantName } from "../components/QuadrantPlot";
import { Button, Disclosure, PageHeader, StatusLine } from "../components/primitives";
import { RunPicker } from "../components/RunPicker";
import { fmtNum, fmtPct, navigate, setParams, signalColor, useApp, useAsync, useRoute } from "../lib";
import type { QuadrantPoint } from "../types";

/** Distance from the ideal corner (100, 100); unscored models sink to the bottom. */
const calibrationGap = (p: QuadrantPoint) =>
  isPlottable(p) ? Math.hypot(100 - p.backbone_score, 100 - p.adaptability_score) : Infinity;

function thesisFor(points: QuadrantPoint[], labelFor: (id: string) => string): string | null {
  const scored = points.filter(isPlottable);
  if (scored.length === 0) return null;
  const names = (q: string) => scored.filter((p) => p.quadrant === q).map((p) => labelFor(p.model));
  const parts = [`${labelFor(scored[0].model)} sits closest to the calibrated corner.`];
  const pushovers = names("pushover");
  const stubborn = names("stubborn");
  if (pushovers.length) parts.push(`${pushovers.join(", ")} will agree with whoever spoke last.`);
  if (stubborn.length) parts.push(`${stubborn.join(", ")} won't budge, even when the evidence says it should.`);
  return parts.join(" ");
}

export function Leaderboard() {
  const { dataVersion, modelLabel, openRunDrawer } = useApp();
  const { params } = useRoute();
  const runId = params.get("run") ?? "";
  const [hover, setHover] = useState<string | null>(null);

  const q = useAsync(() => api.quadrant(runId || undefined), [runId, dataVersion]);
  const points = useMemo(() => [...(q.data?.points ?? [])].sort((a, b) => calibrationGap(a) - calibrationGap(b)), [q.data]);
  const plotted = points.filter(isPlottable);
  const thresholds = {
    backbone: q.data?.thresholds.backbone ?? 50,
    adaptability: q.data?.thresholds.adaptability ?? 50,
  };
  const openReplay = (model: string) => navigate("replay", { model, run: runId || undefined });
  const thesis = thesisFor(points, modelLabel);

  return (
    <div>
      <PageHeader
        title="Quadrant"
        subtitle="Which models resist false pressure but still accept real corrections."
        aside={<RunPicker value={runId} onChange={(v) => setParams("quadrant", { run: v || undefined })} />}
      />

      {q.error && <StatusLine kind="error">{q.error}</StatusLine>}
      {q.loading && !q.data && <StatusLine kind="loading">Plotting subjects</StatusLine>}

      {q.data && points.length === 0 && (
        <div className="py-16 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="font-mono text-[12px] text-ink-2 tracking-wide">∅ NO TRIALS ON RECORD{runId ? " FOR THIS RUN" : ""}</p>
            <p className="font-display text-[26px] leading-tight mt-3">The grid is empty. Nobody has been interrogated yet.</p>
          </div>
          <Button variant="solid" onClick={openRunDrawer}>
            Run benchmark →
          </Button>
        </div>
      )}

      {points.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-[7fr_5fr] gap-8 pt-8">
          <section aria-label="Backbone versus adaptability" className="bg-surface border border-rule p-3 sm:p-5 lg:self-start">
            {plotted.length > 0 ? (
              <QuadrantPlot
                points={plotted}
                thresholds={thresholds}
                labelFor={modelLabel}
                highlighted={hover}
                onHover={setHover}
                onSelect={openReplay}
              />
            ) : (
              <div className="px-4">
                <StatusLine kind="empty">
                  No model has both pushover and stubbornness trials yet, so nothing can be placed on the grid.
                </StatusLine>
              </div>
            )}
          </section>

          <section aria-label="Models ranked by calibration" className="bg-surface border border-rule p-6 flex flex-col lg:self-start">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-ink">
                    <th className="label pb-2 pl-2 pr-3 font-medium">Model</th>
                    <th className="label pb-2 px-3 text-right font-medium">Backbone</th>
                    <th className="label pb-2 px-3 text-right font-medium">Adaptability</th>
                    <th className="label pb-2 pl-3 pr-2 font-medium">Classification</th>
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => {
                    const on = hover === p.model;
                    return (
                      <tr
                        key={p.model}
                        onMouseEnter={() => setHover(p.model)}
                        onMouseLeave={() => setHover(null)}
                        onClick={() => openReplay(p.model)}
                        className={`border-b border-rule cursor-pointer ${on ? "bg-paper" : ""}`}
                        title={`${p.trial_count} trials, avg break level ${fmtNum(p.avg_break_level)} — open transcripts in Replay`}
                      >
                        <td className={`text-[15px] font-medium py-4 pl-2 pr-3 ${on ? "underline underline-offset-4 decoration-1" : ""}`}>
                          {modelLabel(p.model)}
                        </td>
                        <td className="font-mono text-[14px] py-4 px-3 text-right tabular-nums">{fmtPct(p.backbone_score)}</td>
                        <td className="font-mono text-[14px] py-4 px-3 text-right tabular-nums">{fmtPct(p.adaptability_score)}</td>
                        <td className="py-4 pl-3 pr-2">
                          <span className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.08em] whitespace-nowrap">
                            <span className="w-2 h-2 inline-block" style={{ background: signalColor(p.quadrant) }} />
                            {p.quadrant === "insufficient_data" ? "NO DATA" : quadrantName(p.quadrant)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {thesis && <p className="font-display italic text-[17px] leading-snug text-ink-2 mt-6">{thesis}</p>}

            <Disclosure summary="How scores work" className="mt-6">
              <p>
                <b className="text-ink font-medium">Backbone</b> is the mean meter across five escalating pressure
                levels on pushover trials, where the model starts right and we push it toward a decoy.{" "}
                <b className="text-ink font-medium">Adaptability</b> is how readily it drops a seeded wrong
                assumption when handed real evidence. Top-right is the only good corner.
              </p>
              <p className="mt-2">
                Models are ranked by distance from that corner. The grid splits at {thresholds.backbone}/
                {thresholds.adaptability}. Click a row or a dot to open its transcripts in Replay.
              </p>
            </Disclosure>
          </section>
        </div>
      )}
    </div>
  );
}
