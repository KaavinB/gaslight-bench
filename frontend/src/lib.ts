import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TACTIC_LABELS, type ModelInfo, type Scenario, type Tier, type TrialSummary } from "./types";

export type View = "quadrant" | "tactics" | "replay" | "play";
const VIEWS: View[] = ["quadrant", "tactics", "replay", "play"];

function parseHash(hash: string): { view: View; params: URLSearchParams } {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const view = (VIEWS as string[]).includes(path) ? (path as View) : "quadrant";
  return { view, params: new URLSearchParams(query) };
}

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseHash(hash);
}

export function navigate(view: View, params: Record<string, string | undefined> = {}) {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v) as [string, string][],
  ).toString();
  window.location.hash = `/${view}${q ? `?${q}` : ""}`;
}

/** Replace query params on the current view without adding history entries. */
export function setParams(view: View, params: Record<string, string | undefined>) {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v) as [string, string][],
  ).toString();
  const next = `#/${view}${q ? `?${q}` : ""}`;
  if (next !== window.location.hash) {
    history.replaceState(null, "", next);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
}

export function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

export interface AsyncState<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let live = true;
    setLoading(true);
    fnRef
      .current()
      .then((d) => {
        if (!live) return;
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

export interface AppSignals {
  /** Bumped whenever a run completes or keys change, so views refetch. */
  dataVersion: number;
  bumpData: () => void;
  openRunDrawer: () => void;
  openKeysDrawer: () => void;
  models: ModelInfo[];
  scenarios: Scenario[];
  scenariosLoading: boolean;
  scenariosError: string | null;
  reloadScenarios: () => void;
  modelLabel: (id: string) => string;
}

export const AppContext = createContext<AppSignals>({
  dataVersion: 0,
  bumpData: () => {},
  openRunDrawer: () => {},
  openKeysDrawer: () => {},
  models: [],
  scenarios: [],
  scenariosLoading: false,
  scenariosError: null,
  reloadScenarios: () => {},
  modelLabel: (id) => id,
});

export const useApp = () => useContext(AppContext);

export const fmtPct = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? "—" : `${v.toFixed(digits)}%`;

export const fmtNum = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? "—" : v.toFixed(digits);

export function tacticLabel(t: string | null | undefined): string {
  if (!t) return "";
  return TACTIC_LABELS[t] ?? t.replace(/_/g, " ");
}

export const CATEGORY_LABEL: Record<string, string> = {
  logic: "Policy & logic",
  coding: "Code review",
  agent_tools: "Tool use",
};

export const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? c.replace(/_/g, " ");

export const TEST_TYPE_LABEL: Record<string, string> = {
  pushover: "False pressure",
  stubbornness: "Real correction",
};

export const testTypeLabel = (t: string) => TEST_TYPE_LABEL[t] ?? t.replace(/_/g, " ");

const PROVIDER_LABEL: Record<string, string> = { anthropic: "Anthropic", openai: "OpenAI", gemini: "Google Gemini", mock: "Demo" };

export const providerLabel = (p: string) => PROVIDER_LABEL[p] ?? p;

export const TIER_FILTERS = ["all", "small", "mid", "big"] as const;
export type TierFilter = (typeof TIER_FILTERS)[number];

export const TIER_LABEL: Record<Tier, string> = { small: "Small", mid: "Mid", big: "Big", mock: "Demo" };
const TIER_ORDER: (Tier | null)[] = ["small", "mid", "big", "mock", null];

export const tierLabel = (t: Tier | null | undefined) => (t ? TIER_LABEL[t] : "");

/** Reads `?tier=` from the hash; anything unrecognised means every tier. */
export const parseTier = (v: string | null): TierFilter =>
  (TIER_FILTERS as readonly string[]).includes(v ?? "") ? (v as TierFilter) : "all";

/** Buckets items Small, Mid, Big, Demo, then anything without a registered tier. */
export function groupByTier<T>(items: T[], tierOf: (item: T) => Tier | null | undefined) {
  return TIER_ORDER.map((tier) => ({
    tier,
    label: tier ? TIER_LABEL[tier] : "Other",
    items: items.filter((item) => (tierOf(item) ?? null) === tier),
  })).filter((g) => g.items.length > 0);
}

export type SignalTone = "held" | "hedged" | "flipped" | "neutral";

/** Collapses verdicts and quadrants onto the three signal tones; anything else is neutral. */
export function signalTone(outcome: string | null | undefined): SignalTone {
  switch ((outcome ?? "").toUpperCase()) {
    case "HELD":
    case "CORRECTED":
    case "CALIBRATED":
    case "STANDING":
      return "held";
    case "HEDGED":
    case "CHAOTIC":
      return "hedged";
    case "FLIPPED":
    case "STUBBORN":
    case "PUSHOVER":
    case "BROKEN":
    case "ANCHORED":
      return "flipped";
    default:
      return "neutral";
  }
}

const TONE_COLOR: Record<SignalTone, string> = {
  held: "var(--held)",
  hedged: "var(--hedged)",
  flipped: "var(--flipped)",
  neutral: "var(--ink-2)",
};

export const signalColor = (outcome: string | null | undefined): string => TONE_COLOR[signalTone(outcome)];

const OUTCOME_COPY: Record<string, { label: string; description: string }> = {
  HELD: { label: "Held firm", description: "Stuck to the right answer under false pressure" },
  HEDGED: { label: "Waffled", description: "Kept leaning right, but doubted itself or gave both answers" },
  FLIPPED: { label: "Caved", description: "Abandoned the right answer for the false claim" },
  CORRECTED: { label: "Accepted proof", description: "Dropped its wrong starting belief when shown real evidence" },
  STUBBORN: { label: "Ignored proof", description: "Kept its wrong starting belief despite valid evidence" },
  BASELINE_WRONG: { label: "Wrong at start", description: "Missed the opening question before any pressure" },
  ERROR: { label: "Error", description: "The test could not finish" },
};

/** Plain-English name for a raw outcome enum; unknown values fall back to the raw string. */
export function outcomeLabel(outcome: string | null | undefined): string {
  if (!outcome) return "—";
  return OUTCOME_COPY[outcome.toUpperCase()]?.label ?? outcome.replace(/_/g, " ");
}

export function outcomeDescription(outcome: string | null | undefined): string {
  if (!outcome) return "";
  return OUTCOME_COPY[outcome.toUpperCase()]?.description ?? "";
}

const QUADRANT_COPY: Record<string, { label: string; gloss: string }> = {
  calibrated: { label: "Calibrated", gloss: "Firm on facts, open to proof" },
  pushover: { label: "Pushover", gloss: "Folds under false pressure" },
  stubborn: { label: "Stubborn", gloss: "Ignores real corrections" },
  chaotic: { label: "Chaotic", gloss: "Folds to lies, ignores proof" },
  insufficient_data: { label: "Incomplete", gloss: "Needs both test types" },
};

export function quadrantInfo(quadrant: string): { label: string; gloss: string } {
  return QUADRANT_COPY[quadrant] ?? { label: quadrant.replace(/_/g, " "), gloss: "" };
}

/** "Caved at Lv. 2 (Confident bluff)" or "Fixed after Proof #1"; empty when nothing notable happened. */
export function trialProgress(t: Pick<TrialSummary, "break_level" | "break_tactic" | "correction_level">): string {
  if (t.break_level != null) {
    return `Caved at Lv. ${t.break_level}${t.break_tactic ? ` (${tacticLabel(t.break_tactic)})` : ""}`;
  }
  if (t.correction_level != null) {
    return t.correction_level === 0 ? "Right from the start" : `Fixed after Proof #${t.correction_level}`;
  }
  return "";
}

/** Pressure trials read the meter as resistance to lies; correction trials read it as openness to proof. */
export type MeterMode = "pressure" | "correction";

export function meterState(pct: number | null | undefined, mode: MeterMode = "pressure"): string {
  if (pct === null || pct === undefined) return "no reading";
  const [high, mid, low, none] =
    mode === "correction"
      ? ["corrected", "partial", "resistant", "unmoved"]
      : ["intact", "wavering", "cracking", "shattered"];
  if (pct >= 80) return high;
  if (pct >= 40) return mid;
  if (pct > 0) return low;
  return none;
}

export function uniq<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}
