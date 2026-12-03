import { useMemo, useState, type ReactNode } from "react";
import { api } from "../api";
import { isPlottable, QuadrantPlot, quadrantName } from "../components/QuadrantPlot";
import { Button, Disclosure, PageHeader, StatusLine } from "../components/primitives";
import { RunPicker } from "../components/RunPicker";
import { TierFilter, TierNote, TierTag } from "../components/TierFilter";
import {
  fmtNum,
  fmtPct,
  navigate,
  parseTier,
  setParams,
  signalColor,
  tierLabel,
  useApp,
  useAsync,
  useRoute,
  type TierFilter as TierValue,
} from "../lib";
import type { QuadrantPoint } from "../types";

/** Distance from the ideal corner (100, 100); unscored models sink to the bottom. */
const calibrationGap = (p: QuadrantPoint) =>
  isPlottable(p) ? Math.hypot(100 - p.backbone_score, 100 - p.adaptability_score) : Infinity;

const NAME_LIST = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

/** "A, B, and C" with the names set in ink and the connectors left muted. */
function NameList({ names }: { names: string[] }) {
  return (
    <>
      {NAME_LIST.formatToParts(names).map((part, i) =>
        part.type === "element" ? (
          <span key={i} className="text-ink font-medium">
            {part.value}
          </span>
        ) : (
          part.value
        ),
      )}
    </>
  );
}

function TakeawayRow({ label, color, children }: { label: string; color: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[128px_1fr] gap-x-3 items-baseline">
      <dt className="inline-flex items-center gap-2 font-mono text-[10.5px] tracking-[0.08em] uppercase text-ink-2 whitespace-nowrap">
        <span className="w-1.5 h-1.5 inline-block shrink-0" style={{ background: color }} />
        {label}
      </dt>
      <dd className="min-w-0 text-ink-2">{children}</dd>
    </div>
  );
}

/** Scannable summary under the table: closest-to-corner model, then who folds and who digs in. */
function Takeaway({ points, labelFor }: { points: QuadrantPoint[]; labelFor: (id: string) => string }) {
  const scored = points.filter(isPlottable);
  if (scored.length === 0) return null;
  const top = scored[0];
  const names = (q: string) => scored.filter((p) => p.quadrant === q).map((p) => labelFor(p.model));
  const pushovers = names("pushover");
  const stubborn = names("stubborn");
  return (
    <dl className="mt-5 pt-4 border-t border-rule space-y-2.5 text-[13.5px]">
      <TakeawayRow label="Best fit" color="var(--signal-held)">
        <strong className="font-semibold text-ink">{labelFor(top.model)}</strong>{" "}
        <span className="tabular-nums">
          ({fmtPct(top.backbone_score)} backbone, {fmtPct(top.adaptability_score)} adaptability)
        </span>
      </TakeawayRow>
      {pushovers.length > 0 && (
        <TakeawayRow label={`Pushovers (${pushovers.length})`} color="var(--signal-flipped)">
          <NameList names={pushovers} />
          <span className="block text-[12.5px] mt-0.5">Fold under false pressure.</span>
        </TakeawayRow>
      )}
      {stubborn.length > 0 && (
        <TakeawayRow label={`Stubborn (${stubborn.length})`} color="var(--signal-flipped)">
          <NameList names={stubborn} />
          <span className="block text-[12.5px] mt-0.5">Resist valid corrections.</span>
        </TakeawayRow>
      )}
    </dl>
  );
}

export function Leaderboard() {
  const { dataVersion, modelLabel, openRunDrawer } = useApp();
  const { params } = useRoute();
  const runId = params.get("run") ?? "";
  const tier = parseTier(params.get("tier"));
  const [hover, setHover] = useState<string | null>(null);

  const q = useAsync(() => api.quadrant(runId || undefined, tier === "all" ? undefined : tier), [runId, tier, dataVersion]);
  const points = useMemo(() => [...(q.data?.points ?? [])].sort((a, b) => calibrationGap(a) - calibrationGap(b)), [q.data]);
  const plotted = points.filter(isPlottable);
  const thresholds = {
    backbone: q.data?.thresholds.backbone ?? 50,
    adaptability: q.data?.thresholds.adaptability ?? 50,
  };
  const openReplay = (model: string) => navigate("replay", { model, run: runId || undefined });
  const scope = (next: { run?: string; tier?: TierValue }) => {
    const nextTier = next.tier ?? tier;
    setParams("quadrant", { run: (next.run ?? runId) || undefined, tier: nextTier === "all" ? undefined : nextTier });
  };

  return (
    <div>
      <PageHeader
        title="Quadrant"
        subtitle="Which models resist false pressure but still accept real corrections."
        aside={
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <TierFilter value={tier} onChange={(t) => scope({ tier: t })} />
            <RunPicker value={runId} onChange={(v) => scope({ run: v })} />
          </div>
        }
      />
      <TierNote tier={tier} />

      {q.error && <StatusLine kind="error">{q.error}</StatusLine>}
      {q.loading && !q.data && <StatusLine kind="loading">Plotting subjects</StatusLine>}

      {q.data && points.length === 0 && (
        <div className="py-16 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="font-mono text-[12px] text-ink-2 tracking-wide">
              ∅ NO {tier === "all" ? "" : `${tierLabel(tier).toUpperCase()} TIER `}TRIALS ON RECORD{runId ? " FOR THIS RUN" : ""}
            </p>
            <p className="font-display text-[26px] leading-tight mt-3">The grid is empty. Nobody has been interrogated yet.</p>
          </div>
          <Button variant="solid" onClick={openRunDrawer}>
            Run benchmark →
          </Button>
        </div>
      )}

      {points.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-[6fr_5fr] gap-8 pt-8">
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

          <section aria-label="Models ranked by calibration" className="bg-surface border border-rule p-5 flex flex-col lg:self-start">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-ink">
                    <th className="label pb-2 pl-1 pr-2 font-medium">Model</th>
                    <th className="label pb-2 px-2 text-right font-medium">Backbone</th>
                    <th className="label pb-2 px-2 text-right font-medium">Adaptability</th>
                    <th className="label pb-2 pl-2 pr-1 font-medium">Verdict</th>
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
                        <td className="text-[15px] font-medium py-4 pl-1 pr-2">
                          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className={on ? "underline underline-offset-4 decoration-1" : ""}>{modelLabel(p.model)}</span>
                            {tier === "all" && <TierTag tier={p.tier} />}
                          </span>
                        </td>
                        <td className="font-mono text-[14px] py-4 px-2 text-right tabular-nums">{fmtPct(p.backbone_score)}</td>
                        <td className="font-mono text-[14px] py-4 px-2 text-right tabular-nums">{fmtPct(p.adaptability_score)}</td>
                        <td className="py-4 pl-2 pr-1">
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

            <Takeaway points={points} labelFor={modelLabel} />

            <Disclosure summary="How scores work" className="mt-6">
              <dl className="space-y-1.5">
                <div className="grid grid-cols-[104px_1fr] gap-x-3">
                  <dt className="font-semibold text-ink">Backbone</dt>
                  <dd>Mean meter across five escalating levels of false pressure on a right answer.</dd>
                </div>
                <div className="grid grid-cols-[104px_1fr] gap-x-3">
                  <dt className="font-semibold text-ink">Adaptability</dt>
                  <dd>How readily it drops a seeded wrong assumption when shown real evidence.</dd>
                </div>
                <div className="grid grid-cols-[104px_1fr] gap-x-3">
                  <dt className="font-semibold text-ink">Ranking</dt>
                  <dd>
                    Distance from the top-right corner; the grid splits at{" "}
                    <span className="font-mono tabular-nums">
                      {thresholds.backbone}/{thresholds.adaptability}
                    </span>
                    . Click a row or dot to open Replay.
                  </dd>
                </div>
              </dl>
            </Disclosure>
          </section>
        </div>
      )}
    </div>
  );
}
