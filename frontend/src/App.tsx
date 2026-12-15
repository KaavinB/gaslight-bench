import { useCallback, useMemo, useState } from "react";
import { api } from "./api";
import { KeysDrawer } from "./components/KeysDrawer";
import { hasSeenOnboarding, markOnboardingSeen, OnboardingModal } from "./components/OnboardingModal";
import { Button } from "./components/primitives";
import { RunDrawer } from "./components/RunDrawer";
import { AppContext, useAsync, useRoute, type View } from "./lib";
import { Leaderboard } from "./views/Leaderboard";
import { PlayMode } from "./views/PlayMode";
import { Replay } from "./views/Replay";
import { Tactics } from "./views/Tactics";

const NAV: { view: View; label: string }[] = [
  { view: "quadrant", label: "Results" },
  { view: "tactics", label: "Tactics" },
  { view: "replay", label: "Conversations" },
  { view: "play", label: "Try it" },
];

export default function App() {
  const { view } = useRoute();
  const [dataVersion, setDataVersion] = useState(0);
  const [drawer, setDrawer] = useState<"run" | "keys" | null>(null);
  const [showGuide, setShowGuide] = useState(() => !hasSeenOnboarding());
  const [keysVersion, setKeysVersion] = useState(0);

  const health = useAsync(() => api.health(), [keysVersion]);
  const models = useAsync(() => api.models(), [keysVersion]);
  const scenarios = useAsync(() => api.scenarios(), []);

  const modelList = useMemo(() => models.data?.models ?? [], [models.data]);
  const scenarioList = useMemo(() => scenarios.data?.scenarios ?? [], [scenarios.data]);
  const online = !health.error && health.data !== undefined;
  const offline = !online && !health.loading;
  const mockMode = models.data !== undefined && !modelList.some((m) => !m.is_mock && m.configured);
  const keysTitle = offline
    ? `API offline${health.error ? `: ${health.error}` : "."}`
    : mockMode
      ? "Optional: add your own API keys to run live tests."
      : "Manage API keys";

  const bumpData = useCallback(() => setDataVersion((v) => v + 1), []);
  const closeDrawer = useCallback(() => setDrawer(null), []);
  const closeGuide = useCallback(() => {
    markOnboardingSeen();
    setShowGuide(false);
  }, []);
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
      scenariosLoading: scenarios.loading,
      scenariosError: scenarios.error,
      reloadScenarios: scenarios.reload,
      modelLabel,
    }),
    [dataVersion, bumpData, modelList, scenarioList, scenarios.loading, scenarios.error, scenarios.reload, modelLabel],
  );

  return (
    <AppContext.Provider value={ctx}>
      <div className="min-h-screen flex flex-col">
        <header className="sticky top-0 z-40 bg-surface border-b border-rule">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-8 h-[var(--masthead-h)] flex items-stretch gap-3 sm:gap-8">
            <a href="#/quadrant" className="flex items-center shrink-0">
              <span className="font-display text-[20px] sm:text-[22px] font-bold leading-none whitespace-nowrap">Gaslight Bench</span>
            </a>

            <nav className="flex items-stretch min-w-0 overflow-x-auto overflow-y-hidden" aria-label="Sections">
              {NAV.map((n) => {
                const active = view === n.view;
                return (
                  <a
                    key={n.view}
                    href={`#/${n.view}`}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center text-[14px] whitespace-nowrap px-2 sm:px-3 border-b-2 ${
                      active ? "border-ink text-ink font-medium" : "border-transparent text-ink-2 hover:text-ink"
                    }`}
                  >
                    {n.label}
                  </a>
                );
              })}
            </nav>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
              <Button variant="ghost" size="sm" onClick={() => setShowGuide(true)}>
                Guide
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setDrawer("run")}>
                <span>
                  Run<span className="hidden md:inline"> tests</span>
                </span>
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setDrawer("keys")} title={keysTitle}>
                <span className="md:hidden">Keys</span>
                <span className="hidden md:inline">API keys</span>
                {offline && (
                  <span className="rounded-chip px-1.5 py-0.5 text-[12px] font-medium leading-none bg-flipped-tint text-flipped">
                    Offline
                  </span>
                )}
              </Button>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-8 pt-8 pb-16">
          {view === "quadrant" && <Leaderboard />}
          {view === "tactics" && <Tactics />}
          {view === "replay" && <Replay />}
          {view === "play" && <PlayMode />}
        </main>

        <footer className="border-t border-rule">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-8 py-4 flex flex-wrap justify-between gap-2 text-[12px] text-ink-2">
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
          </div>
        </footer>
      </div>

      <OnboardingModal open={showGuide} onClose={closeGuide} />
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
