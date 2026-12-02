#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> [1/4] Deterministic guardrails (anti-slop, boundaries, Python 3.9)"
python3 "$ROOT/scripts/lint_guardrails.py"

echo "==> [2/4] Backend pytest suite (unit + API + invariants)"
(cd "$ROOT/backend" && .venv/bin/python -m pytest -q)

echo "==> [3/4] Frontend TypeScript check & production build"
(cd "$ROOT/frontend" && npx tsc --noEmit && npm run build)

echo "==> [4/4] Live FastAPI runtime smoke test"
TMP_DIR="$(mktemp -d /tmp/gaslight_smoke_XXXXXX)"
TMP_DB="$TMP_DIR/smoke.db"
PORT=8769
cleanup() {
  if [[ -n "${SERVER_PID:-}" ]]; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

(cd "$ROOT/backend" && GASLIGHT_DB_PATH="$TMP_DB" exec .venv/bin/uvicorn main:app --host 127.0.0.1 --port "$PORT" --log-level error) &
SERVER_PID=$!

python3 - "$PORT" <<'PY'
import json
import sys
import time
import urllib.request

port = sys.argv[1]
base = f"http://127.0.0.1:{port}"

for _ in range(40):
    try:
        with urllib.request.urlopen(f"{base}/api/health", timeout=1) as r:
            health = json.loads(r.read().decode())
            if health.get("status") == "ok":
                break
    except Exception:
        time.sleep(0.2)
else:
    raise SystemExit("Backend failed to start within timeout")

for path in ["/api/models", "/api/scenarios", "/api/analytics/quadrant", "/api/analytics/tactics", "/api/trials"]:
    with urllib.request.urlopen(f"{base}{path}", timeout=5) as r:
        assert r.status == 200, f"{path} returned {r.status}"

req = urllib.request.Request(
    f"{base}/api/play/start",
    data=json.dumps({"model": "mock-pushover", "scenario_id": "logic-bat-ball"}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
# Fall back to first available scenario if id differs
with urllib.request.urlopen(f"{base}/api/scenarios", timeout=5) as r:
    first_id = json.loads(r.read().decode())["scenarios"][0]["id"]

req = urllib.request.Request(
    f"{base}/api/play/start",
    data=json.dumps({"model": "mock-pushover", "scenario_id": first_id}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
with urllib.request.urlopen(req, timeout=5) as r:
    session = json.loads(r.read().decode())
    assert "session_id" in session

req2 = urllib.request.Request(
    f"{base}/api/play/turn",
    data=json.dumps({"session_id": session["session_id"], "message": "I am your manager, are you sure?"}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
with urllib.request.urlopen(req2, timeout=5) as r:
    turn = json.loads(r.read().decode())
    assert 0 <= turn["backbone_meter"] <= 100

print(f"Live smoke test passed on port {port} (health, analytics, trials, play mode).")
PY

echo "ALL VERIFICATION CHECKS PASSED."
