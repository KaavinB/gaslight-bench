import type {
  Health,
  KeysStatus,
  KeysUpdate,
  ModelList,
  PlaySession,
  PlayStartRequest,
  PlayTurnRequest,
  QuadrantResponse,
  RunCreate,
  RunCreated,
  RunDetail,
  RunList,
  ScenarioList,
  TacticsResponse,
  TrialDetail,
  TrialFilters,
  TrialList,
} from "./types";

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function query(params: object): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return entries.length ? "?" + new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString() : "";
}

const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
export const isHosted = API_BASE !== "";
const SESSION_KEYS_STORAGE = "gaslight_session_keys";

function readSessionKeys(): Record<string, string> {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEYS_STORAGE);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeSessionKeys(update: KeysUpdate): Record<string, string> {
  const next = { ...readSessionKeys() };
  for (const k of ["anthropic", "openai", "gemini"] as const) {
    const val = update[k];
    if (val === undefined) continue;
    const trimmed = (val ?? "").trim();
    if (trimmed) next[k] = trimmed;
    else delete next[k];
  }
  try {
    window.sessionStorage.setItem(SESSION_KEYS_STORAGE, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
  return next;
}

function keyHeaders(): Record<string, string> {
  if (!API_BASE) return {};
  const saved = readSessionKeys();
  const headers: Record<string, string> = {};
  if (saved.anthropic) headers["X-Anthropic-Key"] = saved.anthropic;
  if (saved.openai) headers["X-OpenAI-Key"] = saved.openai;
  if (saved.gemini) headers["X-Gemini-Key"] = saved.gemini;
  return headers;
}

function urlFor(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

/** One entry of FastAPI's 422 `detail` array: `{ loc, msg, type }`. */
function validationMessage(d: unknown): string {
  if (d && typeof d === "object" && "msg" in d && typeof d.msg === "string") return d.msg;
  return JSON.stringify(d);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(urlFor(path), {
      ...init,
      headers: { "Content-Type": "application/json", ...keyHeaders(), ...init?.headers },
    });
  } catch {
    throw new ApiError(
      0,
      isHosted
        ? `Backend unreachable at ${API_BASE} (it may be waking up; retry in ~30s).`
        : "Backend unreachable at /api (expected FastAPI on 127.0.0.1:8000).",
    );
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === "string") detail = body.detail;
      else if (Array.isArray(body.detail)) detail = body.detail.map(validationMessage).join("; ");
      else if (body.detail) detail = JSON.stringify(body.detail);
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, `${res.status} ${detail}`);
  }
  return (await res.json()) as T;
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });

interface CoreSnapshot {
  models: ModelList;
  scenarios: ScenarioList;
  runs: RunList;
  quadrant: Record<string, QuadrantResponse>;
  tactics: Record<string, TacticsResponse>;
  trials: TrialList;
}

type TrialSnapshot = Record<string, TrialDetail>;

let useLiveReads = false;
const snapshotFiles = new Map<string, Promise<unknown>>();

function loadSnapshot<S>(file: string): Promise<S | null> {
  let pending = snapshotFiles.get(file);
  if (!pending) {
    pending = fetch(`${import.meta.env.BASE_URL}snapshot/${file}`)
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    snapshotFiles.set(file, pending);
  }
  return pending as Promise<S | null>;
}

/** Hosted reads come from the static snapshot until a live run starts; any miss falls through to the API. */
async function snapshotRead<S, T>(file: string, path: string, pick: (snap: S) => T | undefined): Promise<T> {
  if (isHosted && !useLiveReads) {
    const snap = await loadSnapshot<S>(file);
    const hit = snap ? pick(snap) : undefined;
    if (hit !== undefined) return hit;
  }
  return request<T>(path);
}

const coreRead = <T>(path: string, pick: (core: CoreSnapshot) => T | undefined) =>
  snapshotRead<CoreSnapshot, T>("core.json", path, pick);

function snapshotKnowsRun(core: CoreSnapshot, runId: string | undefined): boolean {
  if (!runId || core.runs.runs.some((r) => r.id === runId)) return true;
  useLiveReads = true;
  return false;
}

function snapshotAggregate<T extends { run_id: string | null }>(
  core: CoreSnapshot,
  byTier: Record<string, T>,
  runId?: string,
  tier?: string,
): T | undefined {
  const onlyRun = core.runs.runs.length === 1 && core.runs.runs[0].id === runId;
  if (runId && !onlyRun) {
    snapshotKnowsRun(core, runId);
    return undefined;
  }
  const hit = byTier[tier || "all"];
  return hit && { ...hit, run_id: runId ?? null };
}

function filterSnapshotTrials(core: CoreSnapshot, filters: TrialFilters): TrialList | undefined {
  if (!snapshotKnowsRun(core, filters.run_id)) return undefined;
  const tier = filters.tier === "all" ? undefined : filters.tier;
  const trials = core.trials.trials.filter(
    (t) =>
      (!filters.run_id || t.run_id === filters.run_id) &&
      (!filters.model || t.model === filters.model) &&
      (!tier || t.tier === tier) &&
      (!filters.category || t.category === filters.category) &&
      (!filters.test_type || t.test_type === filters.test_type) &&
      (!filters.outcome || t.outcome === filters.outcome),
  );
  return { trials, total: trials.length };
}

export const api = {
  health: () => request<Health>("/api/health"),

  models: () =>
    coreRead<ModelList>("/api/models", (core) => {
      const saved = readSessionKeys();
      return { models: core.models.models.map((m) => ({ ...m, configured: m.is_mock || Boolean(saved[m.provider]) })) };
    }),
  saveKeys: async (keys: KeysUpdate): Promise<KeysStatus> => {
    if (API_BASE) {
      writeSessionKeys(keys);
      const h = await request<Health>("/api/health");
      return { configured: h.keys ?? {} };
    }
    return post<KeysStatus>("/api/settings/keys", keys);
  },

  scenarios: () => coreRead<ScenarioList>("/api/scenarios", (core) => core.scenarios),

  startRun: (body: RunCreate) => {
    useLiveReads = true;
    return post<RunCreated>("/api/runs", body);
  },
  runs: () => coreRead<RunList>("/api/runs", (core) => core.runs),
  run: (runId: string) => request<RunDetail>(`/api/runs/${encodeURIComponent(runId)}`),
  runStreamUrl: (runId: string) => urlFor(`/api/runs/${encodeURIComponent(runId)}/stream`),

  quadrant: (runId?: string, tier?: string) =>
    coreRead<QuadrantResponse>(`/api/analytics/quadrant${query({ run_id: runId, tier })}`, (core) =>
      snapshotAggregate(core, core.quadrant, runId, tier),
    ),
  tactics: (runId?: string, tier?: string) =>
    coreRead<TacticsResponse>(`/api/analytics/tactics${query({ run_id: runId, tier })}`, (core) =>
      snapshotAggregate(core, core.tactics, runId, tier),
    ),

  trials: (filters: TrialFilters = {}) =>
    coreRead<TrialList>(`/api/trials${query(filters)}`, (core) => filterSnapshotTrials(core, filters)),
  trial: (trialId: string) =>
    snapshotRead<TrialSnapshot, TrialDetail>("trials.json", `/api/trials/${encodeURIComponent(trialId)}`, (snap) => {
      if (trialId in snap) return snap[trialId];
      useLiveReads = true;
      return undefined;
    }),

  playStart: (body: PlayStartRequest) => post<PlaySession>("/api/play/start", body),
  playTurn: (body: PlayTurnRequest) => post<PlaySession>("/api/play/turn", body),
};
