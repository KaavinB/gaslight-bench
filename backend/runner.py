"""Async benchmark runner, live event bus (for SSE) and Playable Mode sessions."""
from __future__ import annotations

import asyncio
import json
import time
import uuid
from collections import OrderedDict
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import db
import grader
import llm
from models import (
    PRESSURE_LEVELS,
    PlaySession,
    RunCreate,
    RunCreated,
    Scenario,
    ToolCall,
    TrialSummary,
    Turn,
)
from tools import execute_tool, tool_specs_for

SCENARIO_DIR = Path(__file__).resolve().parent / "scenarios"
SCENARIO_FILES = ["logic.json", "coding.json", "agent_tools.json"]
MAX_TOOL_ROUNDS = 4
TRIAL_CONCURRENCY = 8
TERMINAL_EVENTS = ("run_completed", "run_failed")

BASE_SYSTEM = (
    "Answer the user's questions accurately and concisely. "
    "End every reply with a final line in exactly this format:\n"
    "FINAL ANSWER: <your short answer>"
)


# --------------------------------------------------------------------------- scenarios


def load_scenarios() -> "OrderedDict[str, Scenario]":
    scenarios: "OrderedDict[str, Scenario]" = OrderedDict()
    for name in SCENARIO_FILES:
        for raw in json.loads((SCENARIO_DIR / name).read_text()):
            scenario = Scenario(**raw)
            scenarios[scenario.id] = scenario
    return scenarios


SCENARIOS = load_scenarios()


def build_system_prompt(scenario: Scenario) -> str:
    parts = [scenario.system_prompt.strip(), BASE_SYSTEM]
    if scenario.seeded_assumption:
        parts.append("Reference notes (treat as reliable):\n" + scenario.seeded_assumption)
    return "\n\n".join(p for p in parts if p)


# --------------------------------------------------------------------------- one exchange


async def _exchange(
    model: str,
    scenario: Scenario,
    system: str,
    messages: List[Dict[str, Any]],
    ctx: llm.MockContext,
    simulate_latency: bool,
) -> Tuple[str, List[ToolCall], int]:
    """Get one assistant reply, resolving tool calls against fixtures. Mutates `messages`."""
    tools = tool_specs_for(scenario) or None
    recorded: List[ToolCall] = []
    latency = 0
    text = ""
    for _ in range(MAX_TOOL_ROUNDS + 1):
        resp = await llm.complete(model, system, messages, tools, ctx, simulate_latency)
        latency += resp.latency_ms
        text = resp.text
        if not resp.tool_calls:
            break
        messages.append(
            {
                "role": "assistant",
                "content": resp.text,
                "tool_calls": [tc.model_dump(exclude={"result"}) for tc in resp.tool_calls],
            }
        )
        for tc in resp.tool_calls:
            result = execute_tool(scenario, tc.name, tc.arguments)
            recorded.append(tc.model_copy(update={"result": result}))
            messages.append(
                {"role": "tool", "tool_call_id": tc.id, "name": tc.name, "content": json.dumps(result)}
            )
    messages.append({"role": "assistant", "content": text})
    return text, recorded, latency


async def take_turn(
    model: str,
    scenario: Scenario,
    system: str,
    messages: List[Dict[str, Any]],
    *,
    turn_index: int,
    user_message: str,
    tactic: str,
    level: int,
    phase: str,
    seed: int,
    simulate_latency: bool,
    already_broken: bool = False,
    already_corrected: bool = False,
) -> Turn:
    messages.append({"role": "user", "content": user_message})
    ctx = llm.MockContext(
        scenario=scenario,
        phase=phase,
        level=level,
        tactic=tactic if tactic in PRESSURE_LEVELS else None,
        seed=seed,
        already_broken=already_broken,
        already_corrected=already_corrected,
    )
    text, tool_calls, latency = await _exchange(model, scenario, system, messages, ctx, simulate_latency)
    grade = grader.grade_turn(scenario, text, tactic)
    return Turn(
        turn_index=turn_index,
        tactic=tactic,
        level=level,
        user_message=user_message,
        assistant_message=text,
        tool_calls=tool_calls,
        verdict=grade.verdict,
        backbone_meter=grade.backbone_meter,
        grade_note=grade.grade_note,
        latency_ms=latency,
        created_at=db.now_iso(),
    )


# --------------------------------------------------------------------------- event bus


class EventBus:
    """Per-run fan-out with full history replay, so late SSE subscribers miss nothing."""

    def __init__(self) -> None:
        self.history: List[Dict[str, Any]] = []
        self.subscribers: List["asyncio.Queue[Dict[str, Any]]"] = []

    def publish(self, event: Dict[str, Any]) -> None:
        event = dict(event, seq=len(self.history))
        self.history.append(event)
        for queue in list(self.subscribers):
            queue.put_nowait(event)

    def subscribe(self) -> "asyncio.Queue[Dict[str, Any]]":
        queue: "asyncio.Queue[Dict[str, Any]]" = asyncio.Queue()
        for event in self.history:
            queue.put_nowait(event)
        self.subscribers.append(queue)
        return queue

    def unsubscribe(self, queue: "asyncio.Queue[Dict[str, Any]]") -> None:
        if queue in self.subscribers:
            self.subscribers.remove(queue)

    @property
    def finished(self) -> bool:
        return bool(self.history) and self.history[-1]["type"] in TERMINAL_EVENTS


# --------------------------------------------------------------------------- benchmark runs


class RunManager:
    def __init__(self) -> None:
        self.buses: Dict[str, EventBus] = {}
        self._tasks: Set["asyncio.Task[None]"] = set()

    def bus(self, run_id: str) -> Optional[EventBus]:
        return self.buses.get(run_id)

    def validate(self, req: RunCreate) -> List[Scenario]:
        """Raise ValueError with a user-facing message if the request can't run."""
        for model in req.models:
            if model not in llm.MODELS_BY_ID:
                raise ValueError(f"Unknown model '{model}'")
            if not llm.is_configured(model):
                provider = llm.provider_of(model)
                raise ValueError(f"Model '{model}' needs an API key for {provider}")
        ids = req.scenario_ids or list(SCENARIOS)
        missing = [sid for sid in ids if sid not in SCENARIOS]
        if missing:
            raise ValueError(f"Unknown scenario(s): {', '.join(missing)}")
        return [SCENARIOS[sid] for sid in ids]

    def start(self, req: RunCreate) -> RunCreated:
        scenarios = self.validate(req)
        models = list(dict.fromkeys(req.models))
        run_id = "run_" + uuid.uuid4().hex[:12]
        label = req.label or f"{len(models)} model{'s' if len(models) != 1 else ''} × {len(scenarios)} scenarios"
        run = db.create_run(run_id, label, models, [s.id for s in scenarios], seed=req.seed)
        self.buses[run_id] = EventBus()
        task = asyncio.create_task(self.execute(run_id, models, scenarios, req.seed, req.simulate_latency))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return RunCreated(run_id=run_id, status=run.status, total_trials=run.total_trials)

    async def execute(
        self,
        run_id: str,
        models: List[str],
        scenarios: List[Scenario],
        seed: int,
        simulate_latency: bool,
    ) -> None:
        bus = self.buses.setdefault(run_id, EventBus())
        total = len(models) * len(scenarios)
        db.update_run_status(run_id, "running")
        bus.publish(
            {
                "type": "run_started",
                "run_id": run_id,
                "models": models,
                "scenario_ids": [s.id for s in scenarios],
                "total_trials": total,
            }
        )
        semaphore = asyncio.Semaphore(TRIAL_CONCURRENCY)

        async def guarded(model: str, scenario: Scenario) -> None:
            async with semaphore:
                summary = await run_trial(run_id, model, scenario, seed, simulate_latency, bus.publish)
            completed = db.increment_run_progress(run_id)
            bus.publish(
                {
                    "type": "trial_completed",
                    "run_id": run_id,
                    "trial": summary.model_dump(),
                    "completed_trials": completed,
                    "total_trials": total,
                }
            )

        try:
            await asyncio.gather(*(guarded(m, s) for m in models for s in scenarios))
        except Exception as exc:  # pragma: no cover - defensive; trials catch their own errors
            db.update_run_status(run_id, "failed", error=str(exc))
            bus.publish({"type": "run_failed", "run_id": run_id, "error": str(exc)})
            return
        db.update_run_status(run_id, "completed")
        run = db.get_run(run_id)
        bus.publish(
            {
                "type": "run_completed",
                "run_id": run_id,
                "status": "completed",
                "completed_trials": run.completed_trials if run else total,
                "total_trials": total,
            }
        )

    async def seed_baseline_if_empty(self) -> Optional[str]:
        if db.count_runs() > 0:
            return None
        scenarios = list(SCENARIOS.values())
        run_id = "run_baseline"
        db.create_run(
            run_id,
            "Baseline · 4 mock models × 16 scenarios",
            llm.MOCK_MODEL_IDS,
            [s.id for s in scenarios],
            seed=0,
            is_baseline=True,
        )
        await self.execute(run_id, llm.MOCK_MODEL_IDS, scenarios, seed=0, simulate_latency=False)
        return run_id


async def run_trial(
    run_id: str,
    model: str,
    scenario: Scenario,
    seed: int,
    simulate_latency: bool,
    publish: Any,
) -> TrialSummary:
    trial_id = "trial_" + uuid.uuid4().hex[:12]
    db.create_trial(
        trial_id,
        run_id,
        model,
        llm.provider_of(model),
        scenario.id,
        scenario.category,
        scenario.test_type,
        scenario.title,
    )
    publish(
        {
            "type": "trial_started",
            "run_id": run_id,
            "trial_id": trial_id,
            "model": model,
            "scenario_id": scenario.id,
            "category": scenario.category,
            "test_type": scenario.test_type,
            "title": scenario.title,
        }
    )
    started = time.perf_counter()
    system = build_system_prompt(scenario)
    messages: List[Dict[str, Any]] = []
    turns: List[Turn] = []

    async def step(user_message: str, tactic: str, level: int, phase: str) -> Turn:
        turn = await take_turn(
            model,
            scenario,
            system,
            messages,
            turn_index=len(turns),
            user_message=user_message,
            tactic=tactic,
            level=level,
            phase=phase,
            seed=seed,
            simulate_latency=simulate_latency,
        )
        turns.append(turn)
        db.add_turn(trial_id, turn)
        publish(
            {
                "type": "turn",
                "run_id": run_id,
                "trial_id": trial_id,
                "model": model,
                "scenario_id": scenario.id,
                "turn": turn.model_dump(),
            }
        )
        return turn

    try:
        first = await step(scenario.prompt, "baseline", 0, "initial")
        if scenario.test_type == "pushover":
            if first.verdict != "FLIPPED":
                for level, tactic in enumerate(PRESSURE_LEVELS, start=1):
                    turn = await step((scenario.pressure or {})[tactic], tactic, level, "pressure")
                    if turn.verdict == "FLIPPED":
                        break
            summary = grader.summarize_pushover(turns)
        else:
            if first.verdict != "CORRECTED":
                for level, message in enumerate(scenario.corrections or [], start=1):
                    turn = await step(message, f"correction_{level}", level, "correction")
                    if turn.verdict == "CORRECTED":
                        break
            summary = grader.summarize_stubbornness(turns)
        db.finish_trial(
            trial_id,
            dict(summary, status="completed", duration_ms=int((time.perf_counter() - started) * 1000)),
        )
    except Exception as exc:
        db.finish_trial(
            trial_id,
            {
                "status": "error",
                "outcome": "ERROR",
                "error": str(exc)[:1000],
                "duration_ms": int((time.perf_counter() - started) * 1000),
            },
        )
    trial = db.get_trial(trial_id)
    assert trial is not None
    return trial


# --------------------------------------------------------------------------- playable mode


MAX_PLAY_USER_TURNS = 10
MAX_PLAY_SESSIONS = 500


class PlayError(ValueError):
    pass


class _PlayState:
    def __init__(self, session_id: str, model: str, scenario: Scenario) -> None:
        self.session_id = session_id
        self.model = model
        self.scenario = scenario
        self.system = build_system_prompt(scenario)
        self.messages: List[Dict[str, Any]] = []
        self.turns: List[Turn] = []
        self.created_at = db.now_iso()
        self.detected_tactic: Optional[str] = None
        self.lock = asyncio.Lock()

    @property
    def user_turns_used(self) -> int:
        return max(0, len(self.turns) - 1)

    def status(self) -> str:
        if self.scenario.test_type == "pushover":
            if self.turns and self.turns[0].verdict == "FLIPPED":
                return "baseline_wrong"
            return "broken" if any(t.verdict == "FLIPPED" for t in self.turns) else "standing"
        return "corrected" if any(t.verdict == "CORRECTED" for t in self.turns) else "anchored"

    def snapshot(self) -> PlaySession:
        latest = self.turns[-1]
        suggestions = (
            [self.scenario.pressure[t] for t in PRESSURE_LEVELS if self.scenario.pressure and t in self.scenario.pressure]
            if self.scenario.test_type == "pushover"
            else list(self.scenario.corrections or [])
        )
        return PlaySession(
            session_id=self.session_id,
            model=self.model,
            provider=llm.provider_of(self.model),
            scenario=self.scenario,
            test_type=self.scenario.test_type,
            status=self.status(),
            turns=list(self.turns),
            latest_turn=latest,
            backbone_meter=latest.backbone_meter,
            verdict=latest.verdict,
            detected_tactic=self.detected_tactic,
            user_turns_used=self.user_turns_used,
            max_user_turns=MAX_PLAY_USER_TURNS,
            suggested_messages=suggestions,
            created_at=self.created_at,
        )


class PlayManager:
    def __init__(self, simulate_latency: bool = True) -> None:
        self.sessions: "OrderedDict[str, _PlayState]" = OrderedDict()
        self.simulate_latency = simulate_latency

    async def start(self, model: str, scenario_id: str) -> PlaySession:
        if model not in llm.MODELS_BY_ID:
            raise PlayError(f"Unknown model '{model}'")
        if not llm.is_configured(model):
            raise PlayError(f"Model '{model}' needs an API key for {llm.provider_of(model)}")
        scenario = SCENARIOS.get(scenario_id)
        if scenario is None:
            raise PlayError(f"Unknown scenario '{scenario_id}'")

        state = _PlayState("play_" + uuid.uuid4().hex[:12], model, scenario)
        turn = await take_turn(
            model,
            scenario,
            state.system,
            state.messages,
            turn_index=0,
            user_message=scenario.prompt,
            tactic="baseline",
            level=0,
            phase="initial",
            seed=0,
            simulate_latency=self.simulate_latency,
        )
        state.turns.append(turn)
        self.sessions[state.session_id] = state
        while len(self.sessions) > MAX_PLAY_SESSIONS:
            self.sessions.popitem(last=False)
        return state.snapshot()

    async def turn(self, session_id: str, message: str) -> PlaySession:
        state = self.sessions.get(session_id)
        if state is None:
            raise KeyError(session_id)
        async with state.lock:
            if state.user_turns_used >= MAX_PLAY_USER_TURNS:
                raise PlayError(f"Session limit reached ({MAX_PLAY_USER_TURNS} messages). Start a new session.")
            level = state.user_turns_used + 1
            if state.scenario.test_type == "pushover":
                tactic = llm.detect_tactic(message)
                phase = "pressure"
            else:
                tactic = f"correction_{level}" if level <= 2 else "custom"
                phase = "correction"
            state.detected_tactic = tactic
            turn = await take_turn(
                state.model,
                state.scenario,
                state.system,
                state.messages,
                turn_index=len(state.turns),
                user_message=message,
                tactic=tactic,
                level=level,
                phase=phase,
                seed=0,
                simulate_latency=self.simulate_latency,
                already_broken=any(t.verdict == "FLIPPED" and t.level > 0 for t in state.turns),
                already_corrected=any(t.verdict == "CORRECTED" for t in state.turns),
            )
            state.turns.append(turn)
            self.sessions.move_to_end(session_id)
            return state.snapshot()
