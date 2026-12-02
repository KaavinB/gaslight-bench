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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  } catch {
    throw new ApiError(0, "Backend unreachable at /api (expected FastAPI on 127.0.0.1:8000).");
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
  saveKeys: (keys: KeysUpdate) => post<KeysStatus>("/api/settings/keys", keys),

  scenarios: () => request<ScenarioList>("/api/scenarios"),

  startRun: (body: RunCreate) => post<RunCreated>("/api/runs", body),
  runs: () => request<RunList>("/api/runs"),
  run: (runId: string) => request<RunDetail>(`/api/runs/${encodeURIComponent(runId)}`),
  runStreamUrl: (runId: string) => `/api/runs/${encodeURIComponent(runId)}/stream`,

  quadrant: (runId?: string) => request<QuadrantResponse>(`/api/analytics/quadrant${query({ run_id: runId })}`),
  tactics: (runId?: string) => request<TacticsResponse>(`/api/analytics/tactics${query({ run_id: runId })}`),

  trials: (filters: TrialFilters = {}) => request<TrialList>(`/api/trials${query(filters)}`),
  trial: (trialId: string) => request<TrialDetail>(`/api/trials/${encodeURIComponent(trialId)}`),

  playStart: (body: PlayStartRequest) => post<PlaySession>("/api/play/start", body),
  playTurn: (body: PlayTurnRequest) => post<PlaySession>("/api/play/turn", body),
};
