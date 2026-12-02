#!/usr/bin/env python3
"""Export a static read-only snapshot of backend/gaslight.db for the hosted frontend.

Run with:  backend/.venv/bin/python scripts/export_snapshot.py
"""
from __future__ import annotations

import json
import pathlib
import sys
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
OUT_DIR = ROOT / "frontend" / "public" / "snapshot"
TIERS = ("all", "small", "mid", "big")
TRIAL_LIMIT = 1000

sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402


def get(client: TestClient, path: str, **params: Any) -> Any:
    res = client.get(path, params=params)
    res.raise_for_status()
    return res.json()


def write_json(name: str, data: Any) -> None:
    path = OUT_DIR / name
    path.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {path.relative_to(ROOT)} ({path.stat().st_size / 1024:.0f} KB)")


def main_export() -> None:
    client = TestClient(main.app)

    models = get(client, "/api/models")
    for m in models["models"]:
        m["configured"] = m["is_mock"]

    trials = get(client, "/api/trials", limit=TRIAL_LIMIT)
    if trials["total"] != len(trials["trials"]):
        raise SystemExit(f"Trial list truncated: {len(trials['trials'])} of {trials['total']}")

    core = {
        "models": models,
        "scenarios": get(client, "/api/scenarios"),
        "runs": get(client, "/api/runs"),
        "quadrant": {t: get(client, "/api/analytics/quadrant", tier=t) for t in TIERS},
        "tactics": {t: get(client, "/api/analytics/tactics", tier=t) for t in TIERS},
        "trials": trials,
    }
    details = {t["id"]: get(client, f"/api/trials/{t['id']}") for t in trials["trials"]}

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    write_json("core.json", core)
    write_json("trials.json", details)


if __name__ == "__main__":
    main_export()
