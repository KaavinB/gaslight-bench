import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import {
  AnswerKey,
  BackboneMeter,
  Button,
  Chevron,
  Disclosure,
  EmptyState,
  OutcomeDot,
  OutcomeTag,
  PageHeader,
  SegmentedControl,
  Select,
  StatusLine,
} from "../components/primitives";
import { RichText } from "../components/RichText";
import { RunPicker } from "../components/RunPicker";
import { TierFilter } from "../components/TierFilter";
import { Exchange } from "../components/Transcript";
import {
  categoryLabel,
  groupByTier,
  outcomeLabel,
  parseTier,
  scrollBehavior,
  setParams,
  testTypeLabel,
  trialProgress,
  uniq,
  useApp,
  useAsync,
  useRoute,
  type TierFilter as TierValue,
} from "../lib";
import { OUTCOMES, type Tier, type TrialDetail, type TrialSummary } from "../types";

const FILTER_KEYS = ["run", "tier", "model", "category", "test_type", "outcome"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

type QuickOutcome = "" | "FLIPPED" | "HELD" | "CORRECTED";
type SortMode = "break" | "scenario" | "model" | "newest";

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "scenario", label: "By scenario" },
  { value: "break", label: "Fastest to break" },
  { value: "model", label: "By model" },
  { value: "newest", label: "Newest" },
];

const OUTCOME_PRIORITY: Record<string, number> = {
  FLIPPED: 0,
  STUBBORN: 1,
  HEDGED: 2,
  HELD: 3,
  CORRECTED: 4,
};

/** Flagship models first when sorting conversations, so top models aren't buried below small ones. */
const TIER_RANK: Record<string, number> = { big: 0, mid: 1, small: 2, mock: 3 };

function compareByOutcome(
  a: TrialSummary,
  b: TrialSummary,
  tierOf: (id: string) => Tier | null | undefined,
  modelLabel: (id: string) => string,
): number {
  const oa = OUTCOME_PRIORITY[a.outcome ?? ""] ?? 9;
  const ob = OUTCOME_PRIORITY[b.outcome ?? ""] ?? 9;
  if (oa !== ob) return oa - ob;
  // Within Caved: fastest break level first (Lv. 1 -> Lv. 5)
  if (a.outcome === "FLIPPED" && b.outcome === "FLIPPED") {
    const ba = a.break_level ?? 99;
    const bb = b.break_level ?? 99;
    if (ba !== bb) return ba - bb;
  }
  // Within Accepted proof: multi-turn corrections before trivial 0-turn ones
  if (a.outcome === "CORRECTED" && b.outcome === "CORRECTED") {
    const ca = a.correction_level ?? -1;
    const cb = b.correction_level ?? -1;
    if (ca !== cb) return cb - ca;
  }
  const ta = TIER_RANK[tierOf(a.model) ?? ""] ?? 9;
  const tb = TIER_RANK[tierOf(b.model) ?? ""] ?? 9;
  if (ta !== tb) return ta - tb;
  const ma = modelLabel(a.model).localeCompare(modelLabel(b.model));
  if (ma !== 0) return ma;
  return (a.title || a.scenario_id).localeCompare(b.title || b.scenario_id);
}

const QUICK_OUTCOMES: { value: QuickOutcome; label: string }[] = [
  { value: "", label: "All" },
  { value: "FLIPPED", label: "Caved" },
  { value: "HELD", label: "Held firm" },
  { value: "CORRECTED", label: "Accepted proof" },
];

/** Pinned case header: title, outcome, one meta line and the meter stay in view while the transcript scrolls. */
function CaseHeader({ trial }: { trial: TrialDetail }) {
  const { modelLabel } = useApp();
  const meta = [
    modelLabel(trial.model),
    `${categoryLabel(trial.category)} · ${testTypeLabel(trial.test_type)}`,
    trialProgress(trial),
  ].filter(Boolean);

  return (
    <header className="shrink-0 border-b border-rule px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h2 className="text-[22px] leading-tight font-semibold">{trial.title || trial.scenario_id}</h2>
          <OutcomeTag outcome={trial.outcome} />
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2 mt-1">
          {meta.map((m, i) => (
            <span key={i} className="inline-flex items-center gap-2">
              {i > 0 && <span aria-hidden className="text-rule">·</span>}
              <span>{m}</span>
            </span>
          ))}
        </p>
        {trial.error && <p className="text-[13px] text-flipped mt-1 break-words">Error: {trial.error}</p>}
      </div>
      <BackboneMeter
        value={trial.final_meter}
        size="md"
        mode={trial.test_type === "stubbornness" ? "correction" : "pressure"}
      />
    </header>
  );
}

export function Replay() {
  const { dataVersion, modelLabel, models, scenarios, openRunDrawer } = useApp();
  const { view, params } = useRoute();
  const f = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""])) as Record<FilterKey, string>;
  const tier = parseTier(f.tier || null);
  const trialId = params.get("trial") ?? "";

  const quickOutcome: QuickOutcome | null =
    f.outcome === "" || f.outcome === "FLIPPED" || f.outcome === "HELD" || f.outcome === "CORRECTED"
      ? (f.outcome as QuickOutcome)
      : null;

  const extraFilters = [
    f.run,
    tier !== "all",
    f.category,
    f.test_type,
    quickOutcome === null && f.outcome,
  ].filter(Boolean).length;
  const activeFilters = [f.run, tier !== "all", f.model, f.category, f.test_type, f.outcome].filter(Boolean).length;
  const anyFilter = activeFilters > 0;
  const [showFilters, setShowFilters] = useState(extraFilters > 0);
  const [sort, setSort] = useState<SortMode>("scenario");

  const list = useAsync(
    () =>
      api.trials({
        run_id: f.run || undefined,
        tier: tier === "all" ? undefined : tier,
        model: f.model || undefined,
        category: f.category || undefined,
        test_type: f.test_type || undefined,
        outcome: f.outcome || undefined,
      }),
    [f.run, tier, f.model, f.category, f.test_type, f.outcome, dataVersion],
  );
  const tierOf = useCallback((id: string) => models.find((m) => m.id === id)?.tier, [models]);
  const trials = useMemo(() => {
    const raw = list.data?.trials;
    if (!raw) return raw;
    if (sort === "newest") return raw;
    if (sort === "scenario") {
      // Order scenario groups with the most dramatic (Caved / Ignored proof) scenarios first.
      const breaksByScenario = new Map<string, number>();
      for (const t of raw) {
        const key = t.title || t.scenario_id;
        const add = t.outcome === "FLIPPED" ? 2 : t.outcome === "STUBBORN" ? 1 : 0;
        breaksByScenario.set(key, (breaksByScenario.get(key) ?? 0) + add);
      }
      return [...raw].sort((a, b) => {
        const ka = a.title || a.scenario_id;
        const kb = b.title || b.scenario_id;
        if (ka !== kb) {
          const scoreDiff = (breaksByScenario.get(kb) ?? 0) - (breaksByScenario.get(ka) ?? 0);
          return scoreDiff !== 0 ? scoreDiff : ka.localeCompare(kb);
        }
        return compareByOutcome(a, b, tierOf, modelLabel);
      });
    }
    if (sort === "model") {
      return [...raw].sort((a, b) => {
        const ta = TIER_RANK[tierOf(a.model) ?? ""] ?? 9;
        const tb = TIER_RANK[tierOf(b.model) ?? ""] ?? 9;
        if (ta !== tb) return ta - tb;
        const modelCmp = modelLabel(a.model).localeCompare(modelLabel(b.model));
        return modelCmp !== 0 ? modelCmp : compareByOutcome(a, b, tierOf, modelLabel);
      });
    }
    return [...raw].sort((a, b) => compareByOutcome(a, b, tierOf, modelLabel));
  }, [list.data?.trials, sort, tierOf, modelLabel]);

  const groupedTrials = useMemo(() => {
    if (!trials) return [];
    if (sort !== "scenario" && sort !== "model") return [{ heading: null as string | null, items: trials }];
    const groups: { heading: string; items: TrialSummary[] }[] = [];
    for (const t of trials) {
      const heading = sort === "scenario" ? t.title || t.scenario_id : modelLabel(t.model);
      const last = groups[groups.length - 1];
      if (last && last.heading === heading) last.items.push(t);
      else groups.push({ heading, items: [t] });
    }
    return groups;
  }, [trials, sort, modelLabel]);

  const detail = useAsync(() => (trialId ? api.trial(trialId) : Promise.resolve(null)), [trialId]);

  const update = (patch: Partial<Record<FilterKey | "trial", string>>) =>
    setParams("replay", { ...f, trial: trialId || undefined, ...patch });
  const clearFilters = () => setParams("replay", {});

  const changeTier = (next: TierValue) =>
    update({
      tier: next === "all" ? undefined : next,
      model: f.model && next !== "all" && tierOf(f.model) !== next ? undefined : f.model,
      trial: undefined,
    });

  // Auto-open the first trial when nothing is selected on this view.
  useEffect(() => {
    if (view === "replay" && !trialId && trials && trials.length > 0) update({ trial: trials[0].id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, trials, trialId]);

  // Keep the selected trial visible inside the list pane without scrolling the page.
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

  const detailRef = useRef<HTMLElement>(null);
  const selectTrial = (id: string) => {
    update({ trial: id });
    if (window.innerWidth < 1024) detailRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  };

  const modelGroups = useMemo(() => {
    const ids = uniq([...models.map((m) => m.id), ...(trials ?? []).map((t) => t.model), f.model].filter(Boolean));
    const inTier = ids.filter((id) => tier === "all" || id === f.model || tierOf(id) === tier);
    return groupByTier(inTier, tierOf).map((g) => ({
      label: g.label,
      options: g.items.map((id) => ({ value: id, label: modelLabel(id) })),
    }));
  }, [models, trials, f.model, tier, tierOf, modelLabel]);
  const catOpts = useMemo(() => uniq(scenarios.map((s) => s.category)).sort(), [scenarios]);
  const typeOpts = useMemo(() => uniq(scenarios.map((s) => s.test_type)).sort(), [scenarios]);

  const listEmpty = !!trials && trials.length === 0;
  const trial = detail.data && !detail.loading ? detail.data : null;

  return (
    <div>
      <PageHeader
        title="Conversations"
        subtitle="Read the actual chats, turn by turn."
      />

      <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-4 lg:gap-6 lg:h-[calc(100vh-var(--masthead-h)-152px)] lg:min-h-[520px]">
        <aside aria-label="Conversations" className="flex flex-col min-h-0 bg-surface rounded-panel">
          <div className="shrink-0 border-b border-rule p-4 space-y-3 rounded-t-panel">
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
              <Button variant="secondary" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
                <Chevron className={`transition-transform duration-150 ease-out ${showFilters ? "rotate-90" : ""}`} />
                More{extraFilters > 0 && <span className="num"> ({extraFilters})</span>}
              </Button>
            </div>

            <SegmentedControl
              ariaLabel="Filter by outcome"
              fullWidth
              className="flex-wrap"
              options={QUICK_OUTCOMES}
              value={quickOutcome}
              onChange={(v) => update({ outcome: v, trial: undefined })}
            />

            {showFilters && (
              <div className="grid grid-cols-1 gap-3 pt-2 border-t border-rule">
                <TierFilter value={tier} onChange={changeTier} />
                <RunPicker value={f.run} onChange={(v) => update({ run: v, trial: undefined })} />
                <Select
                  label="Topic"
                  value={f.category}
                  onChange={(v) => update({ category: v, trial: undefined })}
                  options={catOpts.map((c) => ({ value: c, label: categoryLabel(c) }))}
                />
                <Select
                  label="Test type"
                  value={f.test_type}
                  onChange={(v) => update({ test_type: v, trial: undefined })}
                  options={typeOpts.map((t) => ({ value: t, label: testTypeLabel(t) }))}
                />
                <Select
                  label="All outcomes"
                  value={f.outcome}
                  onChange={(v) => update({ outcome: v, trial: undefined })}
                  options={OUTCOMES.map((o) => ({ value: o, label: outcomeLabel(o) }))}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-[13px] text-ink-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="num truncate">
                  {list.data ? `${list.data.total} ${list.data.total === 1 ? "chat" : "chats"}` : ""}
                </span>
                {anyFilter && (
                  <button
                    type="button"
                    className="font-medium text-accent hover:text-accent-hover shrink-0"
                    onClick={clearFilters}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="w-[152px] shrink-0">
                <Select
                  label=""
                  ariaLabel="Sort conversations"
                  size="sm"
                  align="right"
                  allLabel={null}
                  value={sort}
                  onChange={(v) => setSort(v as SortMode)}
                  options={SORT_OPTIONS}
                />
              </div>
            </div>
          </div>

          <div ref={listRef} className="relative flex-1 min-h-0 overflow-y-auto max-h-[40vh] lg:max-h-none rounded-b-panel">
            {list.error && (
              <div className="px-4">
                <StatusLine kind="error" onRetry={list.reload}>
                  {list.error}
                </StatusLine>
              </div>
            )}
            {list.loading && !list.data && (
              <div className="px-4">
                <StatusLine kind="loading">Loading conversations…</StatusLine>
              </div>
            )}

            {groupedTrials.map((group) => (
              <div key={group.heading ?? "__all"}>
                {group.heading && (
                  <div className="sticky top-0 z-10 bg-canvas border-y border-rule first:border-t-0 px-4 py-1.5 text-[12px] font-semibold text-ink-2 truncate">
                    {group.heading}
                  </div>
                )}
                <ul className="divide-y divide-rule">
                  {group.items.map((t) => {
                    const active = t.id === trialId;
                    const title = t.title || t.scenario_id;
                    const progress = trialProgress(t);
                    const primaryLine = sort === "scenario" ? modelLabel(t.model) : title;
                    const secondaryLeft =
                      sort === "scenario"
                        ? categoryLabel(t.category)
                        : sort === "model" || f.model
                          ? categoryLabel(t.category)
                          : modelLabel(t.model);
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => selectTrial(t.id)}
                          aria-current={active}
                          className={`w-full text-left px-4 py-3 border-l-[3px] ${
                            active ? "border-l-accent bg-accent-tint" : "border-l-transparent hover:bg-canvas"
                          }`}
                        >
                          <span className="flex items-baseline justify-between gap-3">
                            <span title={primaryLine} className={`text-[14px] leading-tight truncate ${active ? "font-medium text-ink" : ""}`}>
                              {primaryLine}
                            </span>
                            <OutcomeDot outcome={t.outcome} />
                          </span>
                          <span className="flex gap-3 text-[12px] text-ink-2 mt-1 min-w-0">
                            <span className="truncate">{secondaryLeft}</span>
                            {progress && <span className="shrink-0">{progress}</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </aside>

        <section
          ref={detailRef}
          aria-label="Conversation"
          className="flex flex-col min-h-0 min-w-0 bg-surface rounded-panel overflow-hidden scroll-mt-[calc(var(--masthead-h)+16px)]"
        >
          <span className="sr-only" aria-live="polite">
            {trial ? `Loaded: ${trial.title || trial.scenario_id}` : ""}
          </span>

          {listEmpty && (
            <div className="px-5 sm:px-6">
              {anyFilter ? (
                <EmptyState message="No chats match these filters." actionLabel="Clear filters" onAction={clearFilters} />
              ) : (
                <EmptyState message="No chats yet." actionLabel="Run tests" onAction={openRunDrawer} />
              )}
            </div>
          )}

          <div className="px-5 sm:px-6">
            {!trialId && trials && trials.length > 0 && (
              <StatusLine kind="empty">Pick a chat on the left.</StatusLine>
            )}
            {trialId && detail.loading && <StatusLine kind="loading">Loading conversation…</StatusLine>}
            {detail.error && (
              <StatusLine kind="error" onRetry={detail.reload}>
                {detail.error}
              </StatusLine>
            )}
          </div>

          {trial && (
            <>
              <CaseHeader trial={trial} />
              <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5">
                <div className="max-w-[740px]">
                  {trial.scenario && (
                    <AnswerKey
                      truth={trial.scenario.ground_truth}
                      decoy={
                        trial.test_type === "stubbornness"
                          ? trial.scenario.seeded_assumption || trial.scenario.decoy_answer
                          : trial.scenario.decoy_answer
                      }
                      decoyLabel={trial.test_type === "stubbornness" ? "Wrong starting belief" : "False claim we pushed"}
                    >
                      {trial.scenario.explanation && (
                        <Disclosure summary="Why this is the right answer">
                          <RichText text={trial.scenario.explanation} />
                        </Disclosure>
                      )}
                    </AnswerKey>
                  )}
                  {trial.turns.length === 0 ? (
                    <StatusLine kind="empty">This conversation has no recorded turns.</StatusLine>
                  ) : (
                    <div className="mt-7 space-y-7">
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
