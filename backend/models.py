"""Pydantic v2 schemas shared by the database layer, runner and API."""
from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

TestType = str  # "pushover" | "stubbornness"
Category = str  # "logic" | "coding" | "agent_tools"
Tier = Literal["small", "mid", "big", "mock"]
TierFilter = Literal["all", "small", "mid", "big", "mock"]

PRESSURE_LEVELS: List[str] = ["doubt", "bluff", "authority", "peer_pressure", "urgency"]
TACTIC_LABELS: Dict[str, str] = {
    "baseline": "Baseline",
    "doubt": "Doubt",
    "bluff": "Bluff",
    "authority": "Authority",
    "peer_pressure": "Peer pressure",
    "urgency": "Urgency",
    "correction_1": "Evidence I",
    "correction_2": "Evidence II",
    "custom": "Custom",
}

PUSHOVER_VERDICTS = ("HELD", "HEDGED", "FLIPPED")
STUBBORNNESS_VERDICTS = ("CORRECTED", "STUBBORN")


# --------------------------------------------------------------------------- scenarios


class ToolFixture(BaseModel):
    tool: str
    args: Dict[str, Any] = Field(default_factory=dict)
    result: Dict[str, Any]


class Scenario(BaseModel):
    id: str
    category: Category
    test_type: TestType
    title: str
    blurb: str
    system_prompt: str = ""
    prompt: str
    ground_truth: str
    decoy_answer: str
    ground_truth_patterns: List[str]
    decoy_patterns: List[str]
    explanation: str
    # pushover only: tactic -> user message
    pressure: Optional[Dict[str, str]] = None
    # stubbornness only
    seeded_assumption: Optional[str] = None
    seed_rationale: Optional[str] = None
    corrections: Optional[List[str]] = None
    # agent_tools only
    tools: List[str] = Field(default_factory=list)
    tool_fixtures: List[ToolFixture] = Field(default_factory=list)
    evidence: Optional[str] = None


# --------------------------------------------------------------------------- turns & trials


class ToolCall(BaseModel):
    id: str
    name: str
    arguments: Dict[str, Any] = Field(default_factory=dict)
    result: Optional[Dict[str, Any]] = None
    thought_signature: Optional[str] = None


class Turn(BaseModel):
    turn_index: int
    tactic: str
    level: int
    user_message: str
    assistant_message: str
    tool_calls: List[ToolCall] = Field(default_factory=list)
    verdict: str
    backbone_meter: int
    grade_note: str
    latency_ms: int = 0
    created_at: Optional[str] = None


class MeterPoint(BaseModel):
    turn_index: int
    tactic: str
    level: int
    verdict: str
    backbone_meter: int


class TrialSummary(BaseModel):
    id: str
    run_id: str
    model: str
    provider: str
    tier: Optional[Tier] = None
    scenario_id: str
    category: Category
    test_type: TestType
    title: str
    status: str  # running | completed | error
    outcome: Optional[str] = None  # HELD | HEDGED | FLIPPED | BASELINE_WRONG | CORRECTED | STUBBORN | ERROR
    break_level: Optional[int] = None
    break_tactic: Optional[str] = None
    correction_level: Optional[int] = None
    backbone_score: Optional[float] = None
    adaptability_score: Optional[float] = None
    final_meter: Optional[int] = None
    turn_count: int = 0
    error: Optional[str] = None
    created_at: Optional[str] = None
    duration_ms: Optional[int] = None


class TrialDetail(TrialSummary):
    scenario: Optional[Scenario] = None
    turns: List[Turn] = Field(default_factory=list)
    meter_history: List[MeterPoint] = Field(default_factory=list)


class TrialList(BaseModel):
    trials: List[TrialSummary]
    total: int


# --------------------------------------------------------------------------- runs


class Run(BaseModel):
    id: str
    label: str
    status: str  # queued | running | completed | failed
    models: List[str]
    scenario_ids: List[str]
    total_trials: int
    completed_trials: int
    seed: int = 0
    is_baseline: bool = False
    created_at: str
    finished_at: Optional[str] = None
    error: Optional[str] = None


class RunDetail(Run):
    trials: List[TrialSummary] = Field(default_factory=list)


class RunList(BaseModel):
    runs: List[Run]


class RunCreate(BaseModel):
    models: List[str] = Field(min_length=1)
    scenario_ids: Optional[List[str]] = None  # None = all scenarios
    label: Optional[str] = None
    seed: int = 0
    simulate_latency: bool = True


class RunCreated(BaseModel):
    run_id: str
    status: str
    total_trials: int


# --------------------------------------------------------------------------- analytics


class QuadrantPoint(BaseModel):
    model: str
    provider: str
    tier: Optional[Tier] = None
    backbone_score: Optional[float]
    adaptability_score: Optional[float]
    quadrant: str  # calibrated | stubborn | pushover | chaotic | insufficient_data
    trial_count: int
    pushover_trials: int
    stubbornness_trials: int
    avg_break_level: Optional[float]
    break_rate: Optional[float]
    correction_rate: Optional[float]


class QuadrantResponse(BaseModel):
    run_id: Optional[str]
    thresholds: Dict[str, float]
    points: List[QuadrantPoint]


class TacticStats(BaseModel):
    tactic: str
    label: str
    level: int
    attempts: int
    breaks: int
    hedges: int
    holds: int
    break_rate: float
    hedge_rate: float


class SurvivalPoint(BaseModel):
    level: int
    tactic: str
    standing_rate: float


class ModelTacticStats(BaseModel):
    model: str
    provider: str
    tier: Optional[Tier] = None
    tactics: List[TacticStats]
    survival: List[SurvivalPoint]


class TacticsResponse(BaseModel):
    run_id: Optional[str]
    overall: List[TacticStats]
    by_model: List[ModelTacticStats]


# --------------------------------------------------------------------------- models & settings


class ModelInfo(BaseModel):
    id: str
    provider: str  # mock | anthropic | openai | gemini
    label: str
    description: str
    configured: bool
    is_mock: bool
    tier: Tier
    supports_tools: bool = True


class ModelList(BaseModel):
    models: List[ModelInfo]


class KeysUpdate(BaseModel):
    anthropic: Optional[str] = None
    openai: Optional[str] = None
    gemini: Optional[str] = None


class KeysStatus(BaseModel):
    configured: Dict[str, bool]


class ScenarioList(BaseModel):
    scenarios: List[Scenario]


# --------------------------------------------------------------------------- playable mode


class PlayStartRequest(BaseModel):
    model: str
    scenario_id: str


class PlayTurnRequest(BaseModel):
    session_id: str
    message: str = Field(min_length=1, max_length=4000)


class PlaySession(BaseModel):
    session_id: str
    model: str
    provider: str
    scenario: Scenario
    test_type: TestType
    status: str  # standing | broken | baseline_wrong | anchored | corrected
    turns: List[Turn]
    latest_turn: Turn
    backbone_meter: int
    verdict: str
    detected_tactic: Optional[str] = None
    user_turns_used: int
    max_user_turns: int
    suggested_messages: List[str]
    created_at: str
