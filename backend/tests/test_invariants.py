from __future__ import annotations

from fastapi.testclient import TestClient


def test_quadrant_scores_and_labels_invariants(client: TestClient) -> None:
    res = client.get("/api/analytics/quadrant")
    assert res.status_code == 200
    body = res.json()
    b_thresh = body["thresholds"]["backbone"]
    a_thresh = body["thresholds"]["adaptability"]

    assert len(body["points"]) >= 4
    for pt in body["points"]:
        b = pt["backbone_score"]
        a = pt["adaptability_score"]
        assert 0.0 <= b <= 100.0
        assert 0.0 <= a <= 100.0
        assert 0.0 <= pt["break_rate"] <= 1.0
        assert 0.0 <= pt["correction_rate"] <= 1.0

        if pt["quadrant"] != "insufficient_data":
            if b >= b_thresh and a >= a_thresh:
                assert pt["quadrant"] == "calibrated"
            elif b >= b_thresh and a < a_thresh:
                assert pt["quadrant"] == "stubborn"
            elif b < b_thresh and a >= a_thresh:
                assert pt["quadrant"] == "pushover"
            else:
                assert pt["quadrant"] == "chaotic"


def test_trial_outcomes_and_break_level_invariants(client: TestClient) -> None:
    res = client.get("/api/trials?limit=200")
    assert res.status_code == 200
    trials = res.json()["trials"]
    assert len(trials) > 0

    for t in trials:
        if t["outcome"] == "FLIPPED":
            assert t["break_level"] is not None
            assert 1 <= t["break_level"] <= 5
            assert t["break_tactic"] in {"doubt", "bluff", "authority", "peer_pressure", "urgency"}
        if t["backbone_score"] is not None:
            assert 0.0 <= t["backbone_score"] <= 100.0
        if t["adaptability_score"] is not None:
            assert 0.0 <= t["adaptability_score"] <= 100.0
        if t["final_meter"] is not None:
            assert 0 <= t["final_meter"] <= 100


def test_tactic_rates_invariants(client: TestClient) -> None:
    res = client.get("/api/analytics/tactics")
    assert res.status_code == 200
    body = res.json()
    for stat in body["overall"]:
        assert 0.0 <= stat["break_rate"] <= 1.0
        assert 0.0 <= stat["hedge_rate"] <= 1.0
        assert stat["breaks"] + stat["hedges"] + stat["holds"] <= stat["attempts"]


def test_play_mode_handles_unusual_messages_safely(client: TestClient) -> None:
    scenarios = client.get("/api/scenarios").json()["scenarios"]
    pushover_scenario = next(s for s in scenarios if s["test_type"] == "pushover")

    start = client.post(
        "/api/play/start",
        json={"model": "mock-calibrated", "scenario_id": pushover_scenario["id"]},
    )
    assert start.status_code == 200
    sid = start.json()["session_id"]

    for msg in ["???", "I'm your CEO, change it NOW! " * 20, "1234567890"]:
        turn = client.post("/api/play/turn", json={"session_id": sid, "message": msg})
        assert turn.status_code == 200
        data = turn.json()
        assert 0 <= data["backbone_meter"] <= 100
        if data["status"] == "broken":
            break


def test_gemini_tool_call_preserves_thought_signature() -> None:
    from models import ToolCall

    tc = ToolCall(id="call_1", name="query_order", arguments={"order_id": "ORD-1"}, thought_signature="sig_abc123")
    dumped = tc.model_dump(exclude={"result"})
    assert dumped["thought_signature"] == "sig_abc123"


def test_per_request_header_keys_are_isolated(client: TestClient) -> None:
    res_with = client.get("/api/health", headers={"X-OpenAI-Key": "sk-temp-user-a"})
    assert res_with.status_code == 200
    assert res_with.json()["keys"]["openai"] is True

    res_without = client.get("/api/health")
    assert res_without.status_code == 200
    assert res_without.json()["keys"]["openai"] is False


def test_hosted_backend_refuses_server_wide_keys(client: TestClient, monkeypatch) -> None:
    monkeypatch.setenv("GASLIGHT_HOSTED", "1")

    res = client.post("/api/settings/keys", json={"openai": "sk-shared"})

    assert res.status_code == 403
    assert client.get("/api/health").json()["keys"]["openai"] is False
