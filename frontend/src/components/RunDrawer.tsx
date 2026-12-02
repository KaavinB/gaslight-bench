import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { useRunPoller } from "../hooks/useRunPoller";
import type { ModelInfo, RunEvent, Scenario } from "../types";
import { categoryLabel, groupByTier, tacticLabel, testTypeLabel, tierLabel, uniq, useApp } from "../lib";
import { Button, Drawer, StatusLine } from "./primitives";

type Phase = "idle" | "launching" | "streaming" | "polling" | "done" | "failed";

interface LogLine {
  t: string;
  text: string;
  tone?: "ok" | "warn" | "bad" | "dim";
}

const clock = () => new Date().toLocaleTimeString("en-GB", { hour12: false });

function toneFor(verdict: string | null | undefined): LogLine["tone"] {
  switch (verdict) {
    case "HELD":
    case "CORRECTED":
      return "ok";
    case "HEDGED":
      return "warn";
    case "FLIPPED":
    case "STUBBORN":
    case "ERROR":
      return "bad";
    default:
      return undefined;
  }
}

function describe(ev: RunEvent, labelFor: (id: string) => string): LogLine {
  const t = clock();
  switch (ev.type) {
    case "run_started":
      return { t, text: `RUN STARTED: ${ev.total_trials} trials (${ev.models.map(labelFor).join(", ")})`, tone: "dim" };
    case "trial_started":
      return { t, text: `▸ ${labelFor(ev.model)} / ${ev.title} (${categoryLabel(ev.category)} / ${testTypeLabel(ev.test_type)})` };
    case "turn":
      return {
        t,
        text: `    T${ev.turn.turn_index} ${tacticLabel(ev.turn.tactic).padEnd(13)} ${ev.turn.verdict.padEnd(9)} ${String(ev.turn.backbone_meter).padStart(3)}%`,
        tone: toneFor(ev.turn.verdict) === "ok" ? "dim" : toneFor(ev.turn.verdict),
      };
    case "trial_completed": {
      const width = String(ev.total_trials).length;
      return {
        t,
        text: `[${String(ev.completed_trials).padStart(width, "0")}/${ev.total_trials}] ${labelFor(ev.trial.model)} / ${ev.trial.title} → ${ev.trial.outcome ?? ev.trial.status.toUpperCase()}`,
        tone: toneFor(ev.trial.outcome),
      };
    }
    case "run_completed":
      return { t, text: "RUN COMPLETED, analytics refreshed", tone: "ok" };
    case "run_failed":
      return { t, text: `RUN FAILED${ev.error ? `: ${ev.error}` : ""}`, tone: "bad" };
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
  const { modelLabel } = useApp();
  const categories = useMemo(() => uniq(scenarios.map((s) => s.category)).sort(), [scenarios]);
  const [selModels, setSelModels] = useState<string[] | null>(null);
  const [selCats, setSelCats] = useState<string[] | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [runId, setRunId] = useState<string | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const logBox = useRef<HTMLDivElement>(null);

  // Defaults: every runnable (configured) model and every category, once data arrives.
  const runnable = models.filter((m) => m.configured);
  const chosenModels = selModels ?? runnable.map((m) => m.id);
  const chosenCats = selCats ?? categories;
  const scenarioIds = scenarios.filter((s) => chosenCats.includes(s.category)).map((s) => s.id);
  const busy = phase === "launching" || phase === "streaming" || phase === "polling";

  const push = (l: LogLine) => setLog((prev) => [...prev.slice(-400), l]);

  const poller = useRunPoller(
    (run) => {
      setProgress({ completed: run.completed_trials, total: run.total_trials });
      if (run.status === "completed" || run.status === "failed") {
        finish(run.status === "completed", `RUN ${run.status.toUpperCase()}`);
      }
    },
    (e) => {
      finish(false, `status check failed: ${e instanceof Error ? e.message : e}`);
    },
  );

  useEffect(() => {
    const el = logBox.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log]);

  useEffect(
    () => () => {
      esRef.current?.close();
    },
    [],
  );

  function finish(ok: boolean, note?: string) {
    esRef.current?.close();
    esRef.current = null;
    poller.stop();
    if (note) push({ t: clock(), text: note, tone: ok ? "ok" : "bad" });
    setPhase(ok ? "done" : "failed");
    if (ok) onComplete();
  }

  function startPolling(id: string) {
    setPhase("polling");
    push({ t: clock(), text: "stream closed — polling run status every 2s", tone: "dim" });
    poller.start(id, 2000);
  }

  async function launch() {
    setLog([]);
    setProgress(null);
    setPhase("launching");
    const allCats = chosenCats.length === categories.length;
    push({
      t: clock(),
      text: `POST /api/runs  models=${chosenModels.length}  scenarios=${allCats ? "all" : scenarioIds.length}`,
      tone: "dim",
    });
    try {
      const { run_id, total_trials } = await api.startRun({
        models: chosenModels,
        scenario_ids: allCats ? null : scenarioIds,
      });
      setRunId(run_id);
      setProgress({ completed: 0, total: total_trials });
      push({ t: clock(), text: `run ${run_id} accepted, ${total_trials} trials queued — opening telemetry stream` });
      setPhase("streaming");

      const es = new EventSource(api.runStreamUrl(run_id));
      esRef.current = es;
      let finished = false;
      es.onmessage = (msg: MessageEvent<string>) => {
        const ev = JSON.parse(msg.data) as RunEvent;
        push(describe(ev, modelLabel));
        if (ev.type === "trial_completed") setProgress({ completed: ev.completed_trials, total: ev.total_trials });
        if (ev.type === "run_completed" || ev.type === "run_failed") {
          finished = true;
          finish(ev.type === "run_completed");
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
      key: t,
      label: tierLabel(t),
      ids: runnable.filter((m) => m.tier === t).map((m) => m.id),
    })),
    { key: "all", label: "All", ids: runnable.map((m) => m.id) },
  ];
  const modelGroups = groupByTier(models, (m) => m.tier);
  const pct = progress && progress.total ? (progress.completed / progress.total) * 100 : null;

  return (
    <Drawer open={open} onClose={onClose} kicker="PROTOCOL / NEW RUN" title="Run the benchmark" width={640}>
      <fieldset disabled={busy} className="grid grid-cols-1 sm:grid-cols-[7fr_5fr] gap-6 border-0 p-0 m-0">
        <div>
          <div className="label mb-2 flex justify-between w-full">
            <span>Subjects ({chosenModels.length}/{runnable.length} runnable)</span>
            {chosenModels.length > 0 && (
              <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => setSelModels([])}>
                none
              </button>
            )}
          </div>
          <div role="group" aria-label="Select a whole tier" className="flex border border-rule w-fit mb-3">
            {quickPicks.map((q, i) => {
              const on = q.ids.length > 0 && sameSet(chosenModels, q.ids);
              return (
                <button
                  key={q.key}
                  type="button"
                  aria-pressed={on}
                  disabled={q.ids.length === 0}
                  title={q.ids.length === 0 ? `Add API keys in API KEYS to run the ${q.label} tier` : `Run only the ${q.label} tier`}
                  onClick={() => setSelModels(on ? [] : q.ids)}
                  className={`font-mono text-[11px] tracking-[0.08em] uppercase px-2.5 py-[7px] leading-none transition-colors duration-150 ease-out disabled:opacity-40 disabled:cursor-not-allowed ${
                    i > 0 ? "border-l border-rule" : ""
                  } ${on ? "bg-ink text-paper" : "text-ink-2 enabled:hover:text-ink enabled:hover:bg-paper"}`}
                >
                  {q.key === "all" ? "All" : q.label}
                </button>
              );
            })}
          </div>
          {models.length === 0 && <StatusLine kind="empty">No models reported by backend.</StatusLine>}
          {modelGroups.map((g) => (
            <div key={g.label} className="mb-3 last:mb-0">
              <div className="label text-ink pb-1 border-b border-ink">{g.label}</div>
              <ul aria-label={`${g.label} tier`}>
                {g.items.map((m) => (
                  <li key={m.id} className="border-b border-rule">
                    <label
                      className={`flex items-center gap-3 py-2 px-1 ${m.configured ? "cursor-pointer hover:bg-paper" : "opacity-50 cursor-not-allowed"}`}
                      title={m.configured ? m.description : `Add a ${m.provider} key in API KEYS to run ${m.label}`}
                    >
                      <input
                        type="checkbox"
                        className="accent-[#141311]"
                        disabled={!m.configured}
                        checked={chosenModels.includes(m.id)}
                        onChange={() => setSelModels(toggle(chosenModels, m.id))}
                      />
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14px] truncate">{m.label}</span>
                        <span className="block font-mono text-[10px] text-ink-2 truncate">
                          {m.provider} / {m.id}
                        </span>
                      </span>
                      <span
                        className="font-mono text-[9px] tracking-[0.08em]"
                        style={{ color: m.is_mock ? "var(--signal-hedged)" : m.configured ? "var(--signal-held)" : "var(--ink-secondary)" }}
                      >
                        {m.is_mock ? "SIM" : m.configured ? "LIVE" : "NO KEY"}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div>
          <div className="label mb-2">Categories</div>
          <ul className="border-t border-rule">
            {categories.map((c) => {
              const n = scenarios.filter((s) => s.category === c).length;
              return (
                <li key={c} className="border-b border-rule">
                  <label className="flex items-center gap-3 py-2 cursor-pointer hover:bg-paper px-1">
                    <input
                      type="checkbox"
                      className="accent-[#141311]"
                      checked={chosenCats.includes(c)}
                      onChange={() => setSelCats(toggle(chosenCats, c))}
                    />
                    <span className="flex-1 text-[14px]">{categoryLabel(c)}</span>
                    <span className="font-mono text-[11px] text-ink-2 tabular-nums">{n}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="font-mono text-[11px] text-ink-2 mt-3 tabular-nums">
            {chosenModels.length} × {scenarioIds.length} = {chosenModels.length * scenarioIds.length} trials
          </p>
        </div>
      </fieldset>

      <div className="flex items-center justify-between gap-4 mt-6 pt-4 border-t border-ink">
        <span className="font-mono text-[11px] text-ink-2 truncate">{runId ? `RUN ${runId}` : "NO ACTIVE RUN"}</span>
        <Button
          variant="solid"
          disabled={busy || chosenModels.length === 0 || scenarioIds.length === 0}
          onClick={launch}
        >
          {busy ? "Running…" : phase === "done" || phase === "failed" ? "Run again" : "Launch run"}
        </Button>
      </div>

      {(log.length > 0 || busy) && (
        <section className="mt-6" aria-live="polite">
          <div className="flex items-baseline justify-between mb-2">
            <span className="label text-ink">Telemetry</span>
            <span className="font-mono text-[11px] tabular-nums text-ink-2">
              {progress ? `${progress.completed}/${progress.total} trials` : phase.toUpperCase()}
            </span>
          </div>
          <div className="h-[2px] bg-rule mb-0">
            <div
              className="h-full bg-ink transition-[width] duration-150 ease-out"
              style={{ width: pct === null ? (phase === "done" ? "100%" : "0%") : `${pct}%` }}
            />
          </div>
          <div ref={logBox} className="bg-ink text-paper font-mono text-[11.5px] leading-[1.6] p-3 h-[280px] overflow-y-auto tabular-nums">
            {log.map((l, i) => (
              <div key={i} className="whitespace-pre-wrap break-words">
                <span className="opacity-50">{l.t} </span>
                <span
                  style={{
                    color:
                      l.tone === "ok"
                        ? "#7FC2A2"
                        : l.tone === "warn"
                          ? "#E2AE55"
                          : l.tone === "bad"
                            ? "#EE8A78"
                            : l.tone === "dim"
                              ? "#A39E92"
                              : undefined,
                  }}
                >
                  {l.text}
                </span>
              </div>
            ))}
            {busy && <span className="cursor-blink">▍</span>}
          </div>
        </section>
      )}
    </Drawer>
  );
}
