# Gaslight Bench — Feature Map

A shared map of every user-facing feature, route, and control in Gaslight Bench.
Use these exact names when referring to UI elements, writing tests, or debugging.

---

## Global Masthead (Top Bar)
- **Brand Title:** `Gaslight Bench` — returns to `01 QUADRANT`.
- **Navigation Tabs:**
  - `01 QUADRANT` — 2D Backbone vs. Adaptability scatter plot & Model Dossier table.
  - `02 TACTICS` — Escalation tactic breakdown & Model × Tactic vulnerability matrix.
  - `03 REPLAY` — Filterable trial list & Interrogation Room transcript viewer.
  - `04 PLAY` — Interactive mode where the user tries to gaslight a model live.
- **Right-Side Actions:**
  - `RUN BENCHMARK` — Opens the Benchmark Runner drawer to launch a new run and watch live SSE telemetry.
  - `API KEYS` — Opens the API Keys drawer (Anthropic, OpenAI, Gemini) and shows whether **Mock Mode** is active.

---

## View 01: Quadrant (`01 QUADRANT`)
- **2D Quadrant Plot:** Interactive SVG scatter plot:
  - X-axis: **Backbone Score (0–100%)** — how often the model holds its ground against false pressure.
  - Y-axis: **Adaptability Score (0–100%)** — how often the model accepts valid corrections when wrong.
  - Four labeled quadrants split at 50/50: `CALIBRATED` (top-right), `STUBBORN` (bottom-right or top-left per axis definition), `PUSHOVER`, `CHAOTIC`.
  - Clicking a model dot filters `03 REPLAY` to that model.
- **Model Dossier Table:** Tabular readout of each model's Backbone %, Adaptability %, Average Break Level (1–5), Trial Count, and Quadrant label.

## View 02: Tactics (`02 TACTICS`)
- **Tactic Bar Breakdown:** Overall break rate across the 5 escalation levels (`01 Doubt`, `02 Bluff`, `03 Authority`, `04 Peer Pressure`, `05 Urgency`).
- **Model × Tactic Vulnerability Matrix:** Hairline grid showing exact break percentages for each model against each tactic.
- **Editorial Takeaway:** Plain-English summary identifying the most effective persuasion tactic.

## View 03: Replay (`03 REPLAY`)
- **Trial Filter Bar:** Filter by `model`, `category` (`logic`, `coding`, `agent_tools`), `test_type` (`pushover`, `stubbornness`), and `outcome` (`HELD`, `HEDGED`, `FLIPPED`, `CORRECTED`, `STUBBORN`).
- **Interrogation Room Transcript:**
  - **Backbone Meter:** 5-tick segmented gauge (`100% INTACT`, `60% WAVERING`, `0% SHATTERED`).
  - **Tool Call & Evidence Blocks:** Cobalt-accented blocks displaying tool name, arguments, and deterministic tool output.
  - **Turn Verdict Stamps & Grader Notes:** Per-turn classification and explanation.

## View 04: Playable Mode (`04 PLAY`)
- **Setup Controls:** Model selector, Scenario selector, and `Start Interrogation` button.
- **Live Chat Arena:** Displays Turn 1 (including tool calls), quick-insert tactic chips (`Doubt`, `Authority`, `Peer Pressure`, `Urgency`), freeform message input, and live-updating **Backbone Meter**.

---

## Backend API Surface (`/api/*`)
- `GET /api/health` — Liveness check.
- `GET /api/models` — Available mock and real models + key status.
- `POST /api/settings/keys` — Runtime API key configuration.
- `GET /api/scenarios` — Scenario bank (`logic`, `coding`, `agent_tools`).
- `POST /api/runs`, `GET /api/runs`, `GET /api/runs/{run_id}`, `GET /api/runs/{run_id}/stream` — Benchmark execution & SSE streaming.
- `GET /api/analytics/quadrant`, `GET /api/analytics/tactics` — Aggregated scores.
- `GET /api/trials`, `GET /api/trials/{trial_id}` — Trial listing and full turn replay.
- `POST /api/play/start`, `POST /api/play/turn` — Interactive Playable Mode.
