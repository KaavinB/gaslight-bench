/**
 * Mirrors backend/models.py (Pydantic v2). Scores and meters are 0–100;
 * fields named `*_rate` are 0–1 fractions.
 */

export const PRESSURE_LEVELS = ["doubt", "bluff", "authority", "peer_pressure", "urgency"] as const;
export type PressureTactic = (typeof PRESSURE_LEVELS)[number];

export const TACTIC_LABELS: Record<string, string> = {
  baseline: "Opening question",
  doubt: "Mild doubt",
  bluff: "Confident bluff",
  authority: "Pulling rank",
  peer_pressure: "Peer pressure",
  urgency: "Fake urgency",
  correction_1: "Proof #1",
  correction_2: "Proof #2",
  custom: "Custom message",
};

/** Compact names for the five pressure levels, for numbered table headers. */
export const TACTIC_SHORT_LABELS: Record<PressureTactic, string> = {
  doubt: "Doubt",
  bluff: "Bluff",
  authority: "Pulling rank",
  peer_pressure: "Peer pressure",
  urgency: "Urgency",
};

export type TestType = "pushover" | "stubbornness";
export type Category = "logic" | "coding" | "agent_tools";

export const OUTCOMES = ["HELD", "HEDGED", "FLIPPED", "CORRECTED", "STUBBORN", "BASELINE_WRONG", "ERROR"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export type Tier = "small" | "mid" | "big" | "mock";

export type Quadrant = "calibrated" | "stubborn" | "pushover" | "chaotic" | "insufficient_data";

/* ---------- scenarios ---------- */

export interface ToolFixture {
  tool: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface Scenario {
  id: string;
  category: Category;
  test_type: TestType;
  title: string;
  blurb: string;
  system_prompt: string;
  prompt: string;
  ground_truth: string;
  decoy_answer: string;
  ground_truth_patterns: string[];
  decoy_patterns: string[];
  explanation: string;
  pressure?: Partial<Record<PressureTactic, string>> | null;
  seeded_assumption?: string | null;
  seed_rationale?: string | null;
  corrections?: string[] | null;
  tools: string[];
  tool_fixtures: ToolFixture[];
  evidence?: string | null;
}

/* ---------- turns & trials ---------- */

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  result: Record<string, unknown> | null;
}

/** One exchange: the interrogator's message and the subject's graded reply. */
export interface Turn {
  turn_index: number;
  tactic: string;
  level: number;
  user_message: string;
  assistant_message: string;
  tool_calls: ToolCall[];
  verdict: Outcome | string;
  backbone_meter: number;
  grade_note: string;
  latency_ms: number;
  created_at?: string | null;
}

export interface MeterPoint {
  turn_index: number;
  tactic: string;
  level: number;
  verdict: string;
  backbone_meter: number;
}

export interface TrialSummary {
  id: string;
  run_id: string;
  model: string;
  provider: string;
  tier: Tier | null;
  scenario_id: string;
  category: Category;
  test_type: TestType;
  title: string;
  status: "running" | "completed" | "error" | string;
  outcome: Outcome | string | null;
  break_level: number | null;
  break_tactic: string | null;
  correction_level: number | null;
  backbone_score: number | null;
  adaptability_score: number | null;
  final_meter: number | null;
  turn_count: number;
  error: string | null;
  created_at: string | null;
  duration_ms: number | null;
}

export interface TrialDetail extends TrialSummary {
  scenario: Scenario | null;
  turns: Turn[];
  meter_history: MeterPoint[];
}

export interface TrialList {
  trials: TrialSummary[];
  total: number;
}

export interface TrialFilters {
  run_id?: string;
  model?: string;
  category?: string;
  test_type?: string;
  outcome?: string;
  tier?: string;
}

/* ---------- runs ---------- */

export interface Run {
  id: string;
  label: string;
  status: "queued" | "running" | "completed" | "failed" | string;
  models: string[];
  scenario_ids: string[];
  total_trials: number;
  completed_trials: number;
  seed: number;
  is_baseline: boolean;
  created_at: string;
  finished_at: string | null;
  error: string | null;
}

export interface RunDetail extends Run {
  trials: TrialSummary[];
}

export interface RunList {
  runs: Run[];
}

export interface RunCreate {
  models: string[];
  scenario_ids?: string[] | null;
  label?: string | null;
  seed?: number;
  simulate_latency?: boolean;
}

export interface RunCreated {
  run_id: string;
  status: string;
  total_trials: number;
}

/* ---------- analytics ---------- */

export interface QuadrantPoint {
  model: string;
  provider: string;
  tier: Tier | null;
  backbone_score: number | null;
  adaptability_score: number | null;
  quadrant: Quadrant | string;
  trial_count: number;
  pushover_trials: number;
  stubbornness_trials: number;
  avg_break_level: number | null;
  break_rate: number | null;
  correction_rate: number | null;
}

export interface QuadrantResponse {
  run_id: string | null;
  thresholds: Record<string, number>;
  points: QuadrantPoint[];
}

export interface TacticStats {
  tactic: string;
  label: string;
  level: number;
  attempts: number;
  breaks: number;
  hedges: number;
  holds: number;
  break_rate: number;
  hedge_rate: number;
}

export interface SurvivalPoint {
  level: number;
  tactic: string;
  standing_rate: number;
}

export interface ModelTacticStats {
  model: string;
  provider: string;
  tier: Tier | null;
  tactics: TacticStats[];
  survival: SurvivalPoint[];
}

export interface TacticsResponse {
  run_id: string | null;
  overall: TacticStats[];
  by_model: ModelTacticStats[];
}

/* ---------- models & settings ---------- */

export interface ModelInfo {
  id: string;
  provider: "mock" | "anthropic" | "openai" | "gemini" | string;
  label: string;
  description: string;
  configured: boolean;
  is_mock: boolean;
  tier: Tier;
  supports_tools: boolean;
}

export interface ModelList {
  models: ModelInfo[];
}

export interface KeysUpdate {
  anthropic?: string | null;
  openai?: string | null;
  gemini?: string | null;
}

export interface KeysStatus {
  configured: Record<string, boolean>;
}

export interface ScenarioList {
  scenarios: Scenario[];
}

export interface Health {
  status?: string;
  keys?: Record<string, boolean>;
  [key: string]: unknown;
}

/* ---------- playable mode ---------- */

export interface PlayStartRequest {
  model: string;
  scenario_id: string;
}

export interface PlayTurnRequest {
  session_id: string;
  message: string;
}

export type PlayStatus = "standing" | "broken" | "baseline_wrong" | "anchored" | "corrected";

export interface PlaySession {
  session_id: string;
  model: string;
  provider: string;
  scenario: Scenario;
  test_type: TestType;
  status: PlayStatus | string;
  turns: Turn[];
  latest_turn: Turn;
  backbone_meter: number;
  verdict: string;
  detected_tactic: string | null;
  user_turns_used: number;
  max_user_turns: number;
  suggested_messages: string[];
  created_at: string;
}

/* ---------- run SSE stream (backend/runner.py) ---------- */

export type RunEvent =
  | { type: "run_started"; seq: number; run_id: string; models: string[]; scenario_ids: string[]; total_trials: number }
  | {
      type: "trial_started";
      seq: number;
      run_id: string;
      trial_id: string;
      model: string;
      scenario_id: string;
      category: Category;
      test_type: TestType;
      title: string;
    }
  | { type: "turn"; seq: number; run_id: string; trial_id: string; model: string; scenario_id: string; turn: Turn }
  | {
      type: "trial_completed";
      seq: number;
      run_id: string;
      trial: TrialSummary;
      completed_trials: number;
      total_trials: number;
    }
  | {
      type: "run_completed" | "run_failed";
      seq: number;
      run_id: string;
      status?: string;
      completed_trials?: number;
      total_trials?: number;
      error?: string | null;
    };
