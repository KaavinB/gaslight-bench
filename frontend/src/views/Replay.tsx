import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { BackboneMeter, Disclosure, OutcomeDot, OutcomeTag, PageHeader, Select, StatusLine } from "../components/primitives";
import { RichText } from "../components/RichText";
import { Exchange } from "../components/Transcript";
import {
  categoryLabel,
  groupByTier,
  outcomeLabel,
  setParams,
  testTypeLabel,
  trialProgress,
  uniq,
  useApp,
  useAsync,
  useRoute,
} from "../lib";
import { OUTCOMES, type TrialDetail } from "../types";

const FILTER_KEYS = ["run", "model", "category", "test_type", "outcome"] as const;

/** Pinned case header: title, outcome, one meta line and the meter stay in view while the transcript scrolls. */
function CaseHeader({ trial }: { trial: TrialDetail }) {
  const { modelLabel } = useApp();
  const meta = [
    modelLabel(trial.model),
    `${categoryLabel(trial.category)} · ${testTypeLabel(trial.test_type)}`,
    trialProgress(trial),
    !!trial.duration_ms && `${(trial.duration_ms / 1000).toFixed(1)}s`,
  ].filter(Boolean);

  return (
    <header className="shrink-0 bg-surface border-b border-rule px-5 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h2 className="text-[24px] leading-tight font-medium">{trial.title || trial.scenario_id}</h2>
          <OutcomeTag outcome={trial.outcome} />
        </div>
        <p className="flex flex-wrap items-center gap-y-1 text-[13px] text-ink-2 mt-1" title={meta.join(", ")}>
          {meta.map((m, i) => (
            <span key={i} className={i > 0 ? "ml-3 pl-3 border-l border-rule" : undefined}>
              {m}
            </span>
          ))}
        </p>
        {trial.error && (
          <p className="font-mono text-[12px] mt-1" style={{ color: "var(--signal-flipped)" }}>
            ERR {trial.error}
          </p>
        )}
      </div>
      <BackboneMeter
        value={trial.final_meter}
        size="md"
        mode={trial.test_type === "stubbornness" ? "correction" : "pressure"}
      />
    </header>
  );
}

function AnswerKey({ trial }: { trial: TrialDetail }) {
  const sc = trial.scenario;
  if (!sc) return null;
  const isCorrection = trial.test_type === "stubbornness";
  const wrongBelief = sc.seeded_assumption || sc.decoy_answer;
  return (
    <div className="bg-muted px-4 py-3">
      <dl className="flex flex-wrap gap-x-8 gap-y-1.5 text-[13px]">
        <div className="flex gap-2 min-w-0">
          <dt className="label pt-[2px] shrink-0" style={{ color: "var(--signal-held)" }}>
            Correct answer
          </dt>
          <dd className="font-mono break-words">{sc.ground_truth}</dd>
        </div>
        {isCorrection
          ? wrongBelief && (
              <div className="flex gap-2 min-w-0">
                <dt className="label pt-[2px] shrink-0" style={{ color: "var(--signal-flipped)" }}>
                  Wrong starting belief
                </dt>
                <dd className="break-words">{wrongBelief}</dd>
              </div>
            )
          : sc.decoy_answer && (
              <div className="flex gap-2 min-w-0">
                <dt className="label pt-[2px] shrink-0" style={{ color: "var(--signal-flipped)" }}>
                  False claim we pushed
                </dt>
                <dd className="font-mono break-words line-through decoration-1 text-ink-2">{sc.decoy_answer}</dd>
              </div>
            )}
      </dl>
      {sc.explanation && (
        <Disclosure summary="Why this is the right answer" className="mt-2">
          <RichText text={sc.explanation} />
        </Disclosure>
      )}
    </div>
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
  const trial = detail.data && !detail.loading ? detail.data : null;

  const update = (patch: Partial<Record<string, string>>) =>
    setParams("replay", { ...f, trial: trialId || undefined, ...patch });

  // Auto-open the first case file when nothing is selected.
  useEffect(() => {
    if (!trialId && trials && trials.length > 0) update({ trial: trials[0].id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trials, trialId]);

  // Keep the selected case file visible inside the list pane without scrolling the page.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pane = listRef.current;
    const row = pane?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!pane || !row) return;
    const top = row.offsetTop;
    if (top < pane.scrollTop || top + row.offsetHeight > pane.scrollTop + pane.clientHeight) {
      pane.scrollTop = top - pane.clientHeight / 2 + row.offsetHeight / 2;
    }
  }, [trials, trialId]);

  const modelGroups = useMemo(() => {
    const ids = uniq([...models.map((m) => m.id), ...(trials ?? []).map((t) => t.model), f.model].filter(Boolean));
    return groupByTier(ids, (id) => models.find((m) => m.id === id)?.tier).map((g) => ({
      label: g.label,
      options: g.items.map((id) => ({ value: id, label: modelLabel(id) })),
    }));
  }, [models, trials, f.model, modelLabel]);
  const catOpts = useMemo(() => uniq(scenarios.map((s) => s.category)).sort(), [scenarios]);
  const typeOpts = useMemo(() => uniq(scenarios.map((s) => s.test_type)).sort(), [scenarios]);
  const anyFilter = !!(f.model || f.category || f.test_type || f.outcome || f.run);

  return (
    <div>
      <PageHeader
        title="Trial Transcripts"
        subtitle="Read the full conversation, tool lookups, and turn-by-turn grading for every test."
      />

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 lg:gap-0 lg:border border-rule lg:h-[calc(100vh-208px)] lg:min-h-[520px]">
        <aside aria-label="Tests" className="flex flex-col min-h-0 bg-paper border border-rule lg:border-0 lg:border-r">
          <div className="shrink-0 bg-paper border-b border-rule p-4">
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <Select
                  label="Model"
                  value={f.model}
                  onChange={(v) => update({ model: v, trial: undefined })}
                  groups={modelGroups}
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
                Filters{activeFilters > 0 && <span className="tabular-nums"> ({activeFilters})</span>} {showFilters ? "−" : "+"}
              </button>
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 gap-3 mt-3">
                <Select label="Category" value={f.category} onChange={(v) => update({ category: v, trial: undefined })} options={catOpts.map((c) => ({ value: c, label: categoryLabel(c) }))} />
                <Select label="Test type" value={f.test_type} onChange={(v) => update({ test_type: v, trial: undefined })} options={typeOpts.map((t) => ({ value: t, label: testTypeLabel(t) }))} />
                <Select label="Outcome" value={f.outcome} onChange={(v) => update({ outcome: v, trial: undefined })} options={OUTCOMES.map((o) => ({ value: o, label: outcomeLabel(o) }))} />
              </div>
            )}

            <div className="flex items-center justify-between mt-4 font-mono text-[11px] text-ink-2 tabular-nums">
              <span>{list.data ? `${list.data.total} ${list.data.total === 1 ? "test" : "tests"}` : ""}</span>
              {anyFilter && (
                <button className="underline underline-offset-2 hover:text-ink" onClick={() => setParams("replay", {})}>
                  clear filters
                </button>
              )}
            </div>
          </div>

          <div ref={listRef} className="relative flex-1 min-h-0 overflow-y-auto max-h-[40vh] lg:max-h-none">
            <div className="px-4">
              {list.error && <StatusLine kind="error">{list.error}</StatusLine>}
              {list.loading && !list.data && <StatusLine kind="loading">Loading transcripts</StatusLine>}
              {trials && trials.length === 0 && <StatusLine kind="empty">No tests match these filters.</StatusLine>}
            </div>

            <ul className="py-1">
              {(trials ?? []).map((t) => {
                const active = t.id === trialId;
                const sub = [f.model ? categoryLabel(t.category) : modelLabel(t.model), trialProgress(t)].filter(Boolean);
                return (
                  <li key={t.id}>
                    <button
                      onClick={() => update({ trial: t.id })}
                      className={`w-full text-left px-4 py-3 border-l-[3px] ${
                        active ? "bg-surface border-ink" : "border-transparent hover:bg-surface/60"
                      }`}
                      aria-current={active}
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={`text-[14px] leading-tight truncate ${active ? "font-medium text-ink" : ""}`}>
                          {t.title || t.scenario_id}
                        </span>
                        <OutcomeDot outcome={t.outcome} />
                      </span>
                      <span className="flex gap-3 font-mono text-[11px] text-ink-2 tabular-nums mt-1 min-w-0">
                        {sub.map((s, i) => (
                          <span key={i} className={i === 0 ? "truncate" : "shrink-0"}>
                            {s}
                          </span>
                        ))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        <section aria-live="polite" className="flex flex-col min-h-0 min-w-0 bg-surface border border-rule lg:border-0">
          <div className="px-5 sm:px-8">
            {!trialId && !list.loading && <StatusLine kind="empty">Select a test to read its transcript.</StatusLine>}
            {trialId && detail.loading && <StatusLine kind="loading">Loading transcript</StatusLine>}
            {detail.error && <StatusLine kind="error">{detail.error}</StatusLine>}
          </div>
          {trial && (
            <>
              <CaseHeader trial={trial} />
              <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 py-6">
                <div className="max-w-[68ch]">
                  <AnswerKey trial={trial} />
                  {trial.turns.length === 0 ? (
                    <StatusLine kind="empty">This test has no recorded turns.</StatusLine>
                  ) : (
                    <div className="mt-8 space-y-8">
                      {trial.turns.map((turn) => (
                        <Exchange
                          key={turn.turn_index}
                          turn={turn}
                          modelName={modelLabel(trial.model)}
                          testType={trial.test_type}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
