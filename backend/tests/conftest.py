from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="session")
def client(tmp_path_factory):
    os.environ["GASLIGHT_DB_PATH"] = str(tmp_path_factory.mktemp("db") / "gaslight-test.db")
    import llm
    import main

    for provider in llm.PROVIDER_ENV:
        llm.keys.set(provider, "")
    main.play_manager.simulate_latency = False

    with TestClient(main.app) as test_client:
        yield test_client

    os.environ.pop("GASLIGHT_DB_PATH", None)


@pytest.fixture(scope="session")
def baseline_run_id(client):
    runs = client.get("/api/runs").json()["runs"]
    return next(r["id"] for r in runs if r["is_baseline"])
