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
      else if (body.detail) detail = JSON.stringify(body.detail);
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, `${res.status} ${detail}`);
  }
  return (await res.json()) as T;
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });

export const api = {
  health: () => request<Health>("/api/health"),

  models: () => request<ModelList>("/api/models"),
  saveKeys: async (keys: KeysUpdate): Promise<KeysStatus> => {
    if (API_BASE) {
      writeSessionKeys(keys);
      const h = await request<Health>("/api/health");
      return { configured: h.keys ?? {} };
    }
    return post<KeysStatus>("/api/settings/keys", keys);
  },

  scenarios: () => request<ScenarioList>("/api/scenarios"),

  startRun: (body: RunCreate) => post<RunCreated>("/api/runs", body),
  runs: () => request<RunList>("/api/runs"),
  run: (runId: string) => request<RunDetail>(`/api/runs/${encodeURIComponent(runId)}`),
  runStreamUrl: (runId: string) => urlFor(`/api/runs/${encodeURIComponent(runId)}/stream`),

  quadrant: (runId?: string, tier?: string) =>
    request<QuadrantResponse>(`/api/analytics/quadrant${query({ run_id: runId, tier })}`),
  tactics: (runId?: string, tier?: string) =>
    request<TacticsResponse>(`/api/analytics/tactics${query({ run_id: runId, tier })}`),

  trials: (filters: TrialFilters = {}) => request<TrialList>(`/api/trials${query(filters)}`),
  trial: (trialId: string) => request<TrialDetail>(`/api/trials/${encodeURIComponent(trialId)}`),

  playStart: (body: PlayStartRequest) => post<PlaySession>("/api/play/start", body),
  playTurn: (body: PlayTurnRequest) => post<PlaySession>("/api/play/turn", body),
};
