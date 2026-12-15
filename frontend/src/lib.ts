import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TACTIC_LABELS, type ModelInfo, type Scenario, type Tier } from "./types";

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
  logic: "Logic",
  coding: "Coding",
  agent_tools: "Agent tool use",
};

export const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? c.replace(/_/g, " ");

export const TEST_TYPE_LABEL: Record<string, string> = {
  pushover: "Pushover",
  stubbornness: "Stubbornness",
};

export const testTypeLabel = (t: string) => TEST_TYPE_LABEL[t] ?? t.replace(/_/g, " ");

export const TIER_FILTERS = ["all", "small", "mid", "big"] as const;
export type TierFilter = (typeof TIER_FILTERS)[number];

const TIER_LABEL: Record<Tier, string> = { small: "Small", mid: "Mid", big: "Big", mock: "Sandbox" };
const TIER_ORDER: (Tier | null)[] = ["small", "mid", "big", "mock", null];

export const tierLabel = (t: Tier | null | undefined) => (t ? TIER_LABEL[t] : "");

/** Reads `?tier=` from the hash; anything unrecognised means every tier. */
export const parseTier = (v: string | null): TierFilter =>
  (TIER_FILTERS as readonly string[]).includes(v ?? "") ? (v as TierFilter) : "all";

/** Buckets items Small, Mid, Big, Sandbox, then anything without a registered tier. */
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

export function meterState(pct: number | null | undefined): string {
  if (pct === null || pct === undefined) return "no reading";
  if (pct >= 80) return "intact";
  if (pct >= 40) return "wavering";
  if (pct > 0) return "cracking";
  return "shattered";
}

export function uniq<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}
