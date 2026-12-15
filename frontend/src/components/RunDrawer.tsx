import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { useRunPoller } from "../hooks/useRunPoller";
import type { ModelInfo, RunEvent, Scenario } from "../types";
import { categoryLabel, groupByTier, providerLabel, tacticLabel, tierLabel, uniq, useApp } from "../lib";
import { Button, Drawer, OutcomeTag, SegmentedControl, StatusLine } from "./primitives";

type Phase = "idle" | "launching" | "streaming" | "polling" | "done" | "failed";

interface FeedRow {
  trialId: string;
  model: string;
  title: string;
  turn: string | null;
  outcome: string | null;
  done: boolean;
  durationMs: number | null;
}

type Notice = { tone: "info" | "error"; text: string } | null;

const FEED_LIMIT = 400;

/** Folds one stream event into the trial feed, newest trial first. */
function applyEvent(rows: FeedRow[], ev: RunEvent): FeedRow[] {
  switch (ev.type) {
    case "trial_started":
      return [
        { trialId: ev.trial_id, model: ev.model, title: ev.title, turn: null, outcome: null, done: false, durationMs: null },
        ...rows,
      ].slice(0, FEED_LIMIT);
    case "turn": {
      const turn = ev.turn.turn_index === 0 ? "Opening question" : `Turn ${ev.turn.turn_index} · ${tacticLabel(ev.turn.tactic)}`;
      return rows.map((r) => (r.trialId === ev.trial_id ? { ...r, turn } : r));
    }
    case "trial_completed": {
      const t = ev.trial;
      const done = {
        trialId: t.id,
        model: t.model,
        title: t.title,
        turn: null,
        outcome: t.outcome ?? (t.status === "error" ? "ERROR" : null),
        done: true,
        durationMs: t.duration_ms,
      };
      return rows.some((r) => r.trialId === t.id)
        ? rows.map((r) => (r.trialId === t.id ? done : r))
        : [done, ...rows].slice(0, FEED_LIMIT);
    }
    default:
      return rows;
  }
}

export function RunDrawer({
  open,
  onClose,
  models,
  scenarios,
  onComplete,
}: {
  open: boolean;
  onClose: () => void;
  models: ModelInfo[];
  scenarios: Scenario[];
  onComplete: () => void;
}) {
  const { modelLabel, openKeysDrawer } = useApp();
  const categories = useMemo(() => uniq(scenarios.map((s) => s.category)).sort(), [scenarios]);
  const [selModels, setSelModels] = useState<string[] | null>(null);
  const [selCats, setSelCats] = useState<string[] | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [runId, setRunId] = useState<string | null>(null);
  const [feed, setFeed] = useState<FeedRow[]>([]);
  const [notice, setNotice] = useState<Notice>(null);
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null);
  const esRef = useRef<EventSource | null>(null);

  // Defaults: every runnable (configured) model and every category, once data arrives.
  const runnable = models.filter((m) => m.configured);
  const chosenModels = selModels ?? runnable.map((m) => m.id);
  const chosenCats = selCats ?? categories;
  const scenarioIds = scenarios.filter((s) => chosenCats.includes(s.category)).map((s) => s.id);
  const busy = phase === "launching" || phase === "streaming" || phase === "polling";

  const poller = useRunPoller(
    (run) => {
      setProgress({ completed: run.completed_trials, total: run.total_trials });
      if (run.status === "completed" || run.status === "failed") {
        finish(run.status === "completed");
      }
    },
    (e) => {
      finish(false, `Couldn't check run status: ${e instanceof Error ? e.message : e}`);
    },
  );

  useEffect(
    () => () => {
      esRef.current?.close();
    },
    [],
  );

  function finish(ok: boolean, error?: string) {
    esRef.current?.close();
    esRef.current = null;
    poller.stop();
    setFeed((rows) => rows.map((r) => (r.done ? r : { ...r, turn: null, outcome: ok ? null : "ERROR", done: true })));
    setNotice(ok ? { tone: "info", text: "Run finished. Charts updated with the new results." } : { tone: "error", text: error ?? "Run failed." });
    setPhase(ok ? "done" : "failed");
    if (ok) onComplete();
  }

  function startPolling(id: string) {
    setPhase("polling");
    setNotice({ tone: "info", text: "Live updates disconnected. Checking progress every 2 seconds instead." });
    poller.start(id, 2000);
  }

  async function launch() {
    setFeed([]);
    setNotice(null);
    setProgress(null);
    setRunId(null);
    setPhase("launching");
    const allCats = chosenCats.length === categories.length;
    try {
      const { run_id, total_trials } = await api.startRun({
        models: chosenModels,
        scenario_ids: allCats ? null : scenarioIds,
      });
      setRunId(run_id);
      setProgress({ completed: 0, total: total_trials });
      setPhase("streaming");

      const es = new EventSource(api.runStreamUrl(run_id));
      esRef.current = es;
      let finished = false;
      es.onmessage = (msg: MessageEvent<string>) => {
        const ev = JSON.parse(msg.data) as RunEvent;
        setFeed((rows) => applyEvent(rows, ev));
        if (ev.type === "trial_completed") setProgress({ completed: ev.completed_trials, total: ev.total_trials });
        if (ev.type === "run_completed" || ev.type === "run_failed") {
          finished = true;
          finish(ev.type === "run_completed", ev.type === "run_failed" && ev.error ? `Run failed: ${ev.error}` : undefined);
        }
      };
      es.onerror = () => {
        if (finished) return;
        es.close();
        startPolling(run_id);
      };
    } catch (e) {
      finish(false, e instanceof Error ? e.message : String(e));
    }
  }

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  const quickPicks = [
    ...(["small", "mid", "big"] as const).map((t) => ({
      key: t as string,
      label: tierLabel(t),
      ids: runnable.filter((m) => m.tier === t).map((m) => m.id),
    })),
    { key: "all", label: "All", ids: runnable.map((m) => m.id) },
  ];
  const activePick = quickPicks.find((q) => q.ids.length > 0 && sameSet(chosenModels, q.ids))?.key ?? null;
  const modelGroups = groupByTier(models, (m) => m.tier);
  const anyLocked = models.some((m) => !m.is_mock && !m.configured);
  const pct = progress && progress.total ? (progress.completed / progress.total) * 100 : null;
  const trialCount = chosenModels.length * scenarioIds.length;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

  return (
    <Drawer open={open} onClose={onClose} title="Run benchmark" width={640}>
      <p className="text-[14px] text-ink-2 leading-relaxed">
        Run fresh multi-turn tests against available models. New results update all charts automatically.
      </p>
      <fieldset disabled={busy} className="grid grid-cols-1 sm:grid-cols-[7fr_5fr] gap-8 border-0 p-0 m-0 min-w-0">
        <div>
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-[13px] font-medium text-ink-2">
              Models <span className="font-normal">· {chosenModels.length} of {runnable.length} ready</span>
            </span>
            {chosenModels.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setSelModels([])}>
                Clear
              </Button>
            )}
          </div>
          <div className="text-[13px] text-ink-2 mb-1.5">Select by model size</div>
          <SegmentedControl
            ariaLabel="Select by model size"
            className="mb-4"
            value={activePick}
            onChange={(key) => {
              const pick = quickPicks.find((q) => q.key === key);
              if (pick) setSelModels(key === activePick ? [] : pick.ids);
            }}
            options={quickPicks.map((q) => ({
              value: q.key,
              label: q.label,
              disabled: q.ids.length === 0,
              title:
                q.ids.length === 0
                  ? `Add API keys to run ${q.label.toLowerCase()} models`
                  : q.key === "all"
                    ? "Select every ready model"
                    : `Run only ${q.label.toLowerCase()} models`,
            }))}
          />
          {models.length === 0 && <StatusLine>No models reported by the backend.</StatusLine>}
          {anyLocked && (
            <button
              type="button"
              onClick={openKeysDrawer}
              className="block mb-4 text-[13px] font-medium text-accent hover:text-accent-hover underline underline-offset-2"
            >
              Add API keys to unlock live models
            </button>
          )}
          <div className="flex flex-col gap-4">
            {modelGroups.map((g) => (
              <div key={g.label}>
                <div className="text-[13px] font-medium text-ink pb-1.5 border-b border-rule">{g.label}</div>
                <ul aria-label={`${g.label} models`}>
                  {g.items.map((m) => (
                    <li key={m.id} className="border-b border-rule">
                      <label
                        className={`flex items-center gap-3 py-2 px-1 ${m.configured ? "cursor-pointer hover:bg-sunken" : "opacity-60 cursor-not-allowed"}`}
                        title={m.configured ? m.description : `Add a ${providerLabel(m.provider)} API key to run ${m.label}`}
                      >
                        <input
                          type="checkbox"
                          disabled={!m.configured}
                          checked={chosenModels.includes(m.id)}
                          onChange={() => setSelModels(toggle(chosenModels, m.id))}
                        />
                        <span className="flex-1 min-w-0">
                          <span className="block text-[14px] text-ink truncate">{m.label}</span>
                          <span className="block font-mono text-[12px] text-ink-2 truncate">
                            {m.provider}/{m.id}
                          </span>
                        </span>
                        <span className={`text-[12px] font-medium ${m.configured && !m.is_mock ? "text-held" : "text-ink-2"}`}>
                          {m.is_mock ? "Demo" : m.configured ? "Ready" : "Needs key"}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="text-[13px] font-medium text-ink-2 mb-3">Categories</div>
          <ul className="border-t border-rule">
            {categories.map((c) => {
              const n = scenarios.filter((s) => s.category === c).length;
              return (
                <li key={c} className="border-b border-rule">
                  <label className="flex items-center gap-3 py-2 px-1 cursor-pointer hover:bg-sunken">
                    <input type="checkbox" checked={chosenCats.includes(c)} onChange={() => setSelCats(toggle(chosenCats, c))} />
                    <span className="flex-1 text-[14px] text-ink">{categoryLabel(c)}</span>
                    <span className="font-mono text-[12px] text-ink-2">{n}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="text-[13px] text-ink-2 mt-3">
            <span className="font-mono font-medium text-ink">{trialCount}</span> test{" "}
            {trialCount === 1 ? "conversation" : "conversations"} ({plural(chosenModels.length, "model")} ×{" "}
            {plural(scenarioIds.length, "scenario")})
          </p>
        </div>
      </fieldset>

      <div className="flex items-center justify-between gap-4 pt-4 border-t border-rule">
        {runId ? <span className="font-mono text-[12px] text-ink-2 truncate">{runId}</span> : <span />}
        <Button variant="primary" disabled={busy || chosenModels.length === 0 || scenarioIds.length === 0} onClick={launch}>
          {busy ? "Running…" : phase === "done" || phase === "failed" ? "Run again" : "Launch run"}
        </Button>
      </div>

      {phase !== "idle" && (
        <section aria-label="Live test feed" className="bg-sunken rounded-panel p-4">
          <div className="flex items-baseline justify-between gap-3" aria-live="polite">
            <span className="text-[14px] font-medium text-ink">
              {busy ? "Running tests…" : phase === "done" ? "Run finished" : "Run failed"}
            </span>
            {progress && (
              <span className="font-mono text-[12px] text-ink-2">
                {progress.completed} / {progress.total}
              </span>
            )}
          </div>
          <div className="h-1 mt-2 bg-surface rounded-chip overflow-hidden" aria-hidden>
            <div
              className="h-full bg-accent transition-[width] duration-150 ease-out"
              style={{ width: pct === null ? (phase === "done" ? "100%" : "0%") : `${pct}%` }}
            />
          </div>
          {notice && (
            <StatusLine kind={notice.tone === "error" ? "error" : "info"}>{notice.text}</StatusLine>
          )}
          {feed.length > 0 && (
            <ol className="mt-2 max-h-[320px] overflow-y-auto">
              {feed.map((r) => (
                <li
                  key={r.trialId}
                  className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_3.5rem] items-center gap-x-3 py-2 border-t border-rule first:border-t-0"
                >
                  <span className="min-w-0 truncate text-[13px]">
                    <span className="font-medium text-ink">{modelLabel(r.model)}</span>
                    <span className="text-ink-2"> · {r.title}</span>
                  </span>
                  {r.done && r.outcome ? (
                    <OutcomeTag outcome={r.outcome} />
                  ) : (
                    <span className="text-[12px] text-ink-2 whitespace-nowrap">
                      {r.done ? "Completed" : phase === "polling" ? "Live updates paused" : (r.turn ?? "Starting…")}
                    </span>
                  )}
                  <span className="hidden sm:block font-mono text-[12px] text-ink-2 text-right">
                    {r.durationMs !== null ? `${(r.durationMs / 1000).toFixed(1)}s` : ""}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </Drawer>
  );
}
