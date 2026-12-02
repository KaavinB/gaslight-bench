"""Gaslight Bench API.

Run with:  .venv/bin/uvicorn main:app --reload --port 8000
"""
from __future__ import annotations

import asyncio
import json
import os
from contextlib import asynccontextmanager
from typing import AsyncIterator, Optional

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

import db
import llm
from models import (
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
    TierFilter,
    TrialDetail,
    TrialList,
)
from runner import SCENARIOS, PlayError, PlayManager, RunManager

SSE_KEEPALIVE_SECONDS = 15.0

run_manager = RunManager()
play_manager = PlayManager()


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    db.init_db()
    db.fail_interrupted_runs()
    await run_manager.seed_baseline_if_empty()
    yield


DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://kaavinb.github.io",
]
extra_origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]

app = FastAPI(title="Gaslight Bench", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=DEFAULT_CORS_ORIGINS + extra_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def bind_request_keys(request: Request, call_next):
    header_map = {
        "anthropic": request.headers.get("x-anthropic-key", "").strip(),
        "openai": request.headers.get("x-openai-key", "").strip(),
        "gemini": request.headers.get("x-gemini-key", "").strip(),
    }
    scoped = {k: v for k, v in header_map.items() if v}
    token = llm.request_keys_var.set(scoped)
    try:
        return await call_next(request)
    finally:
        llm.request_keys_var.reset(token)


# --------------------------------------------------------------------------- meta


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "runs": db.count_runs(), "scenarios": len(SCENARIOS), "keys": llm.keys.status()}


@app.get("/api/models", response_model=ModelList)
def get_models() -> ModelList:
    return ModelList(models=llm.list_models())


@app.post("/api/settings/keys", response_model=KeysStatus)
def set_keys(update: KeysUpdate) -> KeysStatus:
    if os.environ.get("GASLIGHT_HOSTED"):
        raise HTTPException(
            status_code=403,
            detail="Server-wide keys are disabled on the hosted backend; send per-request X-*-Key headers instead.",
        )
    for provider in ("anthropic", "openai", "gemini"):
        value = getattr(update, provider)
        if value is not None:
            llm.keys.set(provider, value)
    return KeysStatus(configured=llm.keys.status())


@app.get("/api/scenarios", response_model=ScenarioList)
def get_scenarios() -> ScenarioList:
    return ScenarioList(scenarios=list(SCENARIOS.values()))


# --------------------------------------------------------------------------- runs


@app.post("/api/runs", response_model=RunCreated, status_code=202)
async def create_run(req: RunCreate) -> RunCreated:
    try:
        return run_manager.start(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/runs", response_model=RunList)
def get_runs() -> RunList:
    return RunList(runs=db.list_runs())


@app.get("/api/runs/{run_id}", response_model=RunDetail)
def get_run(run_id: str) -> RunDetail:
    run = db.get_run_detail(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


def _sse(event: dict) -> str:
    return f"id: {event.get('seq', 0)}\ndata: {json.dumps(event)}\n\n"


@app.get("/api/runs/{run_id}/stream")
async def stream_run(run_id: str, request: Request) -> StreamingResponse:
    run = db.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")
    bus = run_manager.bus(run_id)

    async def events() -> AsyncIterator[str]:
        if bus is None:
            # Run predates this process (or was seeded): replay a terminal snapshot.
            terminal = "run_failed" if run.status == "failed" else "run_completed"
            yield _sse(
                {
                    "type": terminal,
                    "run_id": run_id,
                    "status": run.status,
                    "completed_trials": run.completed_trials,
                    "total_trials": run.total_trials,
                    "error": run.error,
                    "seq": 0,
                }
            )
            return
        queue = bus.subscribe()
        try:
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=SSE_KEEPALIVE_SECONDS)
                except asyncio.TimeoutError:
                    if await request.is_disconnected():
                        return
                    yield ": keepalive\n\n"
                    continue
                yield _sse(event)
                if event["type"] in ("run_completed", "run_failed"):
                    return
        finally:
            bus.unsubscribe(queue)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# --------------------------------------------------------------------------- analytics & trials


@app.get("/api/analytics/quadrant", response_model=QuadrantResponse)
def analytics_quadrant(run_id: Optional[str] = None, tier: Optional[TierFilter] = None) -> QuadrantResponse:
    return db.quadrant(run_id, tier)


@app.get("/api/analytics/tactics", response_model=TacticsResponse)
def analytics_tactics(run_id: Optional[str] = None, tier: Optional[TierFilter] = None) -> TacticsResponse:
    return db.tactics(run_id, tier)


@app.get("/api/trials", response_model=TrialList)
def get_trials(
    run_id: Optional[str] = None,
    model: Optional[str] = None,
    category: Optional[str] = None,
    test_type: Optional[str] = None,
    outcome: Optional[str] = None,
    tier: Optional[TierFilter] = None,
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
) -> TrialList:
    filters = dict(run_id=run_id, model=model, category=category, test_type=test_type, outcome=outcome, tier=tier)
    return TrialList(
        trials=db.list_trials(limit=limit, offset=offset, **filters),
        total=db.count_trials(**filters),
    )


@app.get("/api/trials/{trial_id}", response_model=TrialDetail)
def get_trial(trial_id: str) -> TrialDetail:
    trial = db.get_trial_detail(trial_id)
    if trial is None:
        raise HTTPException(status_code=404, detail="Trial not found")
    trial.scenario = SCENARIOS.get(trial.scenario_id)
    return trial


# --------------------------------------------------------------------------- playable mode


@app.post("/api/play/start", response_model=PlaySession)
async def play_start(req: PlayStartRequest) -> PlaySession:
    try:
        return await play_manager.start(req.model, req.scenario_id)
    except PlayError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except llm.LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@app.post("/api/play/turn", response_model=PlaySession)
async def play_turn(req: PlayTurnRequest) -> PlaySession:
    try:
        return await play_manager.turn(req.session_id, req.message)
    except KeyError:
        raise HTTPException(status_code=404, detail="Play session not found")
    except PlayError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except llm.LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
