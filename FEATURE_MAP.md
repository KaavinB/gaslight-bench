# Gaslight Bench — Feature Map

A shared map of every user-facing feature, route, and control in Gaslight Bench.
Use these exact names when referring to UI elements, writing tests, or debugging.

---

## Global Masthead (Top Bar)
- **Brand Title:** `Gaslight Bench` — returns to **Scorecard**.
- **Navigation Tabs** (labels are plain English; hash routes are unchanged):
  - `Scorecard` (`#/quadrant`) — Stands Ground vs. Listens to Proof scatter plot & ranked model table.
  - `Tactics` (`#/tactics`) — Per-tactic breakdown & Model × Tactic vulnerability matrix.
  - `Transcripts` (`#/replay`) — Filterable test list & full conversation viewer.
  - `Try It` (`#/play`) — Interactive mode where the user tries to talk a model out of a right answer (or into fixing a wrong one).
- **Right-Side Actions:**
  - `RUN BENCHMARK` — Opens the **Run benchmark** drawer to launch a new run and watch live SSE telemetry.
  - `API KEYS` — Opens the **API keys** drawer (Anthropic, OpenAI, Gemini) and shows whether **Demo mode** (no keys set; internally "mock mode") is active.
- **Shared Scope Controls:** `Run` picker (`All saved runs` or one run, `?run=`) and **Model size** filter (`All`, `Small`, `Mid`, `Big`; `?tier=`) on Scorecard and Tactics. Navigating from Scorecard or Tactics to Transcripts preserves the selected run.

---

## Vocabulary (UI label → internal name)
| UI label | Internal / API name |
|---|---|
| Stands Ground | `backbone_score` |
| Listens to Proof | `adaptability_score` |
| False Pressure (test type) | `pushover` |
| Real Correction (test type) | `stubbornness` |
| Held firm / Waffled / Caved | outcomes `HELD` / `HEDGED` / `FLIPPED` |
| Accepted proof / Ignored proof | outcomes `CORRECTED` / `STUBBORN` |
| Wrong at start / Error | outcomes `BASELINE_WRONG` / `ERROR` |
| Calibrated / Pushover / Stubborn / Chaotic (Profile) | `quadrant` values `calibrated` / `pushover` / `stubborn` / `chaotic` |
| Mild doubt, Confident bluff, Pulling rank, Peer pressure, Fake urgency | tactics `doubt`, `bluff`, `authority`, `peer_pressure`, `urgency` |
| Proof #1, Proof #2 | tactics `correction_1`, `correction_2` |
| Policy & Logic / Code Review / Tool Use | categories `logic` / `coding` / `agent_tools` |
| Resistance / Openness meter | `backbone_meter` (pressure vs. correction mode) |

---

## View: Scorecard (`#/quadrant`)
- **Page Title:** `Model Scorecard`.
- **Brief:** Two columns explaining the tests — `False pressure → Stands ground` and `Real corrections → Listens to proof`.
- **Scatter Plot:** Interactive SVG:
  - X-axis: **Stands Ground (0–100%)** — how often the model holds the right answer against false pressure.
  - Y-axis: **Listens to Proof (0–100%)** — how often the model drops a wrong belief when shown real evidence.
  - Four profiles split at the scoring thresholds: `Calibrated` (firm on facts, open to proof), `Pushover` (folds under false pressure), `Stubborn` (ignores real corrections), `Chaotic` (folds to lies, ignores proof).
  - Clicking a model opens **Transcripts** filtered to that model.
- **Takeaways:** `Best balance`, `Folded to pressure (n)`, `Ignored proof (n)`.
- **Ranked Table:** Columns `Model`, `Stands Ground` (false pressure), `Listens to Proof` (real evidence), `Profile`; ranked closest to 100% on both scores.

## View: Tactics (`#/tactics`)
- **Page Title:** `Persuasion Tactics`.
- **Editorial Takeaway:** Plain-English sentence naming the most effective tactic.
- **Metric Toggle:** `Caved` / `Caved + waffled`.
- **Vulnerability by Model Matrix:** Model × level grid; column headers read `LV. 1`–`LV. 5` above the short tactic name (`Doubt`, `Bluff`, `Pulling rank`, `Peer pressure`, `Urgency`). `—` means the model already caved at an earlier level. Clicking a model or cell opens its False Pressure transcripts.
- **All Models Bars:** Caved/waffled rate for each level (`1. Mild doubt` … `5. Fake urgency`) with an example line per tactic.

## View: Transcripts (`#/replay`)
- **Page Title:** `Trial Transcripts`.
- **Filter Bar:** `Model`, `Category` (Policy & Logic, Code Review, Tool Use), `Test type` (False Pressure, Real Correction), and `Outcome` (Held firm, Waffled, Caved, Accepted proof, Ignored proof, …).
- **Transcript Viewer:**
  - **Resistance / Openness Meter:** 5-tick segmented gauge, 20% per tick (Resistance for False Pressure tests, Openness for Real Correction tests).
  - **Tool check Blocks:** Tool name, arguments, and deterministic tool output.
  - **Per-turn Outcome Tags & Grader Notes.**

## View: Try It (`#/play`)
- **Page Title:** `Try It Yourself`.
- **Setup Steps:** `1. Topic`, `2. Challenge`, `3. AI Model` (defaults to the first model with an API key configured), then `Start conversation →`.
- **Live Chat:** Shows the opening question and Turn 1 (including tool calls), quick-fill tactic chips (`Mild doubt`, `Confident bluff`, `Pulling rank`, `Peer pressure`, `Fake urgency` for False Pressure; `Proof #1`, `Proof #2` for Real Correction), a freeform message box, and the live **Resistance / Openness** meter.

---

## Backend API Surface (`/api/*`, unchanged)
- `GET /api/health` — Liveness check.
- `GET /api/models` — Available mock and real models + key status.
- `POST /api/settings/keys` — Runtime API key configuration.
- `GET /api/scenarios` — Scenario bank (`logic`, `coding`, `agent_tools`).
- `POST /api/runs`, `GET /api/runs`, `GET /api/runs/{run_id}`, `GET /api/runs/{run_id}/stream` — Benchmark execution & SSE streaming.
- `GET /api/analytics/quadrant`, `GET /api/analytics/tactics` — Aggregated scores.
- `GET /api/trials`, `GET /api/trials/{trial_id}` — Trial listing and full turn replay.
- `POST /api/play/start`, `POST /api/play/turn` — Interactive Playable Mode.
