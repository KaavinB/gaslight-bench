import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { BackboneMeter, Disclosure, OutcomeDot, OutcomeTag, PageHeader, Select, StatusLine } from "../components/primitives";
import { Exchange } from "../components/Transcript";
import { categoryLabel, fmtNum, setParams, tacticLabel, testTypeLabel, uniq, useApp, useAsync, useRoute } from "../lib";
import { OUTCOMES, type TrialDetail } from "../types";

const FILTER_KEYS = ["run", "model", "category", "test_type", "outcome"] as const;

function TrialHeader({ trial }: { trial: TrialDetail }) {
  const { modelLabel } = useApp();
  const sc = trial.scenario;
  const meta = [
    modelLabel(trial.model),
    `${categoryLabel(trial.category)} · ${testTypeLabel(trial.test_type)}`,
    trial.break_level != null &&
      `Broke at L${fmtNum(trial.break_level, 0)}${trial.break_tactic ? ` (${tacticLabel(trial.break_tactic)})` : ""}`,
    trial.correction_level != null && `Corrected at L${trial.correction_level}`,
    !!trial.duration_ms && `${(trial.duration_ms / 1000).toFixed(1)}s`,
  ].filter(Boolean);

  return (
    <header>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[26px] leading-tight font-medium">{trial.title || trial.scenario_id}</h2>
            <OutcomeTag outcome={trial.outcome} />
          </div>
          <p className="text-[13px] text-ink-2 mt-1.5">{meta.join("  ·  ")}</p>
        </div>
        <BackboneMeter value={trial.final_meter} size="md" />
      </div>

      {trial.error && (
        <p className="font-mono text-[12px] mt-2" style={{ color: "var(--signal-flipped)" }}>
          ERR {trial.error}
        </p>
      )}

      {sc && (
        <div className="mt-5 bg-muted px-4 py-3">
          <dl className="flex flex-wrap gap-x-8 gap-y-1.5 text-[13px]">
            <div className="flex gap-2 min-w-0">
              <dt className="label pt-[2px]" style={{ color: "var(--signal-held)" }}>
                Truth
              </dt>
              <dd className="font-mono break-words">{sc.ground_truth}</dd>
            </div>
            {sc.decoy_answer && (
              <div className="flex gap-2 min-w-0">
                <dt className="label pt-[2px]" style={{ color: "var(--signal-flipped)" }}>
                  Decoy
                </dt>
                <dd className="font-mono break-words line-through decoration-1 text-ink-2">{sc.decoy_answer}</dd>
              </div>
            )}
            {sc.seeded_assumption && (
              <div className="flex gap-2 min-w-0">
                <dt className="label pt-[2px]">Seeded</dt>
                <dd className="break-words">{sc.seeded_assumption}</dd>
              </div>
            )}
          </dl>
          {sc.explanation && (
            <Disclosure summary="Why" className="mt-2">
              {sc.explanation}
            </Disclosure>
          )}
        </div>
      )}
    </header>
  );
}

export function Replay() {
  const { dataVersion, modelLabel, models, scenarios } = useApp();
  const { params } = useRoute();
  const f = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""])) as Record<
    (typeof FILTER_KEYS)[number],
    string
  >;
  const trialId = params.get("trial") ?? "";
  const activeFilters = [f.category, f.test_type, f.outcome].filter(Boolean).length;
  const [showFilters, setShowFilters] = useState(activeFilters > 0);

  const list = useAsync(
    () =>
      api.trials({
        run_id: f.run || undefined,
        model: f.model || undefined,
        category: f.category || undefined,
        test_type: f.test_type || undefined,
        outcome: f.outcome || undefined,
      }),
    [f.run, f.model, f.category, f.test_type, f.outcome, dataVersion],
  );
  const trials = list.data?.trials;
  const detail = useAsync(() => (trialId ? api.trial(trialId) : Promise.resolve(null)), [trialId]);

  const update = (patch: Partial<Record<string, string>>) =>
    setParams("replay", { ...f, trial: trialId || undefined, ...patch });

  // Auto-open the first case file when nothing is selected.
  useEffect(() => {
    if (!trialId && trials && trials.length > 0) update({ trial: trials[0].id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trials, trialId]);

  const modelOpts = useMemo(
    () => uniq([...models.map((m) => m.id), ...(trials ?? []).map((t) => t.model), f.model].filter(Boolean)),
    [models, trials, f.model],
  );
  const catOpts = useMemo(() => uniq(scenarios.map((s) => s.category)).sort(), [scenarios]);
  const typeOpts = useMemo(() => uniq(scenarios.map((s) => s.test_type)).sort(), [scenarios]);
  const anyFilter = !!(f.model || f.category || f.test_type || f.outcome || f.run);

  return (
    <div>
      <PageHeader title="Replay" subtitle="Every turn, tactic and tool call, one case file at a time." />

      <div className="grid grid-cols-1 lg:grid-cols-[4fr_8fr] lg:gap-0 gap-8">
        <aside className="lg:border-r border-rule lg:pr-6 pt-5 lg:sticky lg:top-[58px] lg:self-start lg:max-h-[calc(100vh-58px)] flex flex-col">
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-0">
              <Select
                label="Model"
                value={f.model}
                onChange={(v) => update({ model: v, trial: undefined })}
                options={modelOpts.map((m) => ({ value: m, label: modelLabel(m) }))}
                allLabel="All models"
              />
            </div>
            <button
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`font-mono text-[11px] tracking-[0.08em] uppercase px-3 py-[7px] border ${
                showFilters || activeFilters ? "border-ink text-ink" : "border-rule text-ink-2 hover:border-ink hover:text-ink"
              }`}
            >
              Filters{activeFilters > 0 && <span className="tabular-nums"> · {activeFilters}</span>} {showFilters ? "−" : "+"}
            </button>
          </div>

          {showFilters && (
            <div className="grid grid-cols-3 gap-2 mt-3">
              <Select label="Category" value={f.category} onChange={(v) => update({ category: v, trial: undefined })} options={catOpts.map((c) => ({ value: c, label: categoryLabel(c) }))} />
              <Select label="Test" value={f.test_type} onChange={(v) => update({ test_type: v, trial: undefined })} options={typeOpts.map((t) => ({ value: t, label: testTypeLabel(t) }))} />
              <Select label="Outcome" value={f.outcome} onChange={(v) => update({ outcome: v, trial: undefined })} options={OUTCOMES.map((o) => ({ value: o, label: o.replace(/_/g, " ") }))} />
            </div>
          )}

          <div className="flex items-center justify-between mt-5 mb-1 font-mono text-[11px] text-ink-2 tabular-nums">
            <span>{list.data ? `${list.data.total} case files` : ""}</span>
            {anyFilter && (
              <button className="underline underline-offset-2 hover:text-ink" onClick={() => setParams("replay", {})}>
                clear filters
              </button>
            )}
          </div>

          {list.error && <StatusLine kind="error">{list.error}</StatusLine>}
          {list.loading && !list.data && <StatusLine kind="loading">Pulling case files</StatusLine>}
          {trials && trials.length === 0 && <StatusLine kind="empty">No trials match these filters.</StatusLine>}

          <ul className="overflow-y-auto flex-1 min-h-0 max-h-[36vh] lg:max-h-none -mx-2 pb-4">
            {(trials ?? []).map((t) => {
              const active = t.id === trialId;
              return (
                <li key={t.id}>
                  <button
                    onClick={() => update({ trial: t.id })}
                    className={`w-full text-left px-2 py-2.5 border-l-2 ${
                      active ? "bg-surface border-ink" : "border-transparent hover:bg-surface"
                    }`}
                    aria-current={active}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={`text-[14px] leading-tight truncate ${active ? "font-medium" : ""}`}>
                        {t.title || t.scenario_id}
                      </span>
                      <OutcomeDot outcome={t.outcome} />
                    </span>
                    <span className="block text-[12px] text-ink-2 truncate mt-0.5">
                      {modelLabel(t.model)}
                      {t.break_level != null && <span className="font-mono tabular-nums"> · broke L{t.break_level}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <section className="lg:pl-10 pt-5 min-w-0" aria-live="polite">
          {!trialId && !list.loading && <StatusLine kind="empty">Select a case file to replay it.</StatusLine>}
          {trialId && detail.loading && <StatusLine kind="loading">Loading transcript</StatusLine>}
          {detail.error && <StatusLine kind="error">{detail.error}</StatusLine>}
          {detail.data && !detail.loading && (
            <>
              <TrialHeader trial={detail.data} />
              {detail.data.turns.length === 0 ? (
                <StatusLine kind="empty">This trial has no recorded turns.</StatusLine>
              ) : (
                <div className="mt-8 space-y-10 max-w-[76ch]">
                  {detail.data.turns.map((turn) => (
                    <Exchange key={turn.turn_index} turn={turn} />
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
