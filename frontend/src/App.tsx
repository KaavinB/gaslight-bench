import { useCallback, useMemo, useState } from "react";
import { api } from "./api";
import { KeysDrawer } from "./components/KeysDrawer";
import { RunDrawer } from "./components/RunDrawer";
import { AppContext, useAsync, useRoute, type View } from "./lib";
import { Leaderboard } from "./views/Leaderboard";
import { PlayMode } from "./views/PlayMode";
import { Replay } from "./views/Replay";
import { Tactics } from "./views/Tactics";

const NAV: { view: View; label: string }[] = [
  { view: "quadrant", label: "Quadrant" },
  { view: "tactics", label: "Tactics" },
  { view: "replay", label: "Replay" },
  { view: "play", label: "Play" },
];

export default function App() {
  const { view } = useRoute();
  const [dataVersion, setDataVersion] = useState(0);
  const [drawer, setDrawer] = useState<"run" | "keys" | null>(null);
  const [keysVersion, setKeysVersion] = useState(0);

  const health = useAsync(() => api.health(), [keysVersion]);
  const models = useAsync(() => api.models(), [keysVersion]);
  const scenarios = useAsync(() => api.scenarios(), []);

  const modelList = useMemo(() => models.data?.models ?? [], [models.data]);
  const scenarioList = useMemo(() => scenarios.data?.scenarios ?? [], [scenarios.data]);
  const online = !health.error && health.data !== undefined;
  const mockMode = !modelList.some((m) => !m.is_mock && m.configured);
  const liveModelCount = modelList.filter((m) => !m.is_mock).length;

  const bumpData = useCallback(() => setDataVersion((v) => v + 1), []);
  const closeDrawer = useCallback(() => setDrawer(null), []);
  const modelLabel = useCallback(
    (id: string) => modelList.find((m) => m.id === id)?.label ?? id,
    [modelList],
  );

  const ctx = useMemo(
    () => ({
      dataVersion,
      bumpData,
      openRunDrawer: () => setDrawer("run"),
      openKeysDrawer: () => setDrawer("keys"),
      models: modelList,
      scenarios: scenarioList,
      modelLabel,
    }),
    [dataVersion, bumpData, modelList, scenarioList, modelLabel],
  );

  return (
    <AppContext.Provider value={ctx}>
      <div className="min-h-screen flex flex-col">
        <header className="sticky top-0 z-40 bg-paper border-b-2 border-ink">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-14 flex items-stretch gap-3 sm:gap-8">
            <a href="#/quadrant" className="flex items-center shrink-0">
              <span className="font-display text-[20px] sm:text-[24px] font-semibold tracking-[-0.03em] leading-none whitespace-nowrap">
                Gaslight<span className="italic font-normal"> Bench</span>
              </span>
            </a>

            <nav className="flex items-stretch min-w-0 overflow-x-auto overflow-y-hidden" aria-label="Sections">
              {NAV.map((n) => {
                const active = view === n.view;
                return (
                  <a
                    key={n.view}
                    href={`#/${n.view}`}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center text-[14px] whitespace-nowrap px-2 sm:px-3 border-b-[3px] ${
                      active ? "text-ink font-medium" : "border-transparent text-ink-2 hover:text-ink"
                    }`}
                    style={active ? { borderBottomColor: "var(--signal-flipped)" } : undefined}
                  >
                    {n.label}
                  </a>
                );
              })}
            </nav>

            <div className="ml-auto flex items-center gap-2 shrink-0">
              <button
                onClick={() => setDrawer("run")}
                className="font-mono text-[11px] font-medium tracking-[0.1em] bg-ink text-paper px-2.5 sm:px-3 py-2 border border-ink hover:bg-[#2b2925]"
              >
                RUN<span className="hidden md:inline"> BENCHMARK</span>
              </button>
              <button
                onClick={() => setDrawer("keys")}
                title={
                  !online
                    ? (health.loading ? "Connecting to API…" : `API offline${health.error ? ` — ${health.error}` : ""}`)
                    : mockMode
                      ? "Sandbox mode active — click to add API keys"
                      : "API keys"
                }
                className="inline-flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.1em] px-2.5 sm:px-3 py-2 border border-ink hover:bg-ink hover:text-paper"
              >
                <span>
                  <span className="hidden md:inline">API </span>KEYS
                </span>
                {(!online || mockMode) && (
                  <span
                    aria-label={!online ? "API offline" : "Mock mode"}
                    className="w-1.5 h-1.5 inline-block"
                    style={{ background: !online ? "var(--signal-flipped)" : "var(--signal-hedged)" }}
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 pt-6 pb-16">
          {view === "quadrant" && <Leaderboard />}
          {view === "tactics" && <Tactics />}
          {view === "replay" && <Replay />}
          {view === "play" && <PlayMode />}
        </main>

        <footer className="border-t border-rule">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-4 flex flex-wrap justify-between gap-2 text-[12px] text-ink-2">
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <span className="text-ink">Gaslight Bench</span>
              <a
                href="https://github.com/KaavinB/gaslight-bench"
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                GitHub
              </a>
            </span>
            <span className="tabular-nums">
              {liveModelCount} models, {scenarioList.length} scenarios
            </span>
          </div>
        </footer>
      </div>

      <RunDrawer
        open={drawer === "run"}
        onClose={closeDrawer}
        models={modelList}
        scenarios={scenarioList}
        onComplete={bumpData}
      />
      <KeysDrawer
        open={drawer === "keys"}
        onClose={closeDrawer}
        models={modelList}
        mockMode={mockMode}
        onSaved={() => {
          setKeysVersion((v) => v + 1);
          bumpData();
        }}
      />
    </AppContext.Provider>
  );
}
