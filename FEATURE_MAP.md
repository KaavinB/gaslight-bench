# Gaslight Bench — Feature Map

Every user-facing view, control, and label, named exactly as the UI shows it.
Use these names in tests, bug reports, and code review.

---

## Masthead
- **Wordmark:** `Gaslight Bench`. Links to `Quadrant`.
- **Nav tabs:** `Quadrant`, `Tactics`, `Replay`, `Play`. The active tab has an ink underline.
- **Actions (right):**
  - `Run benchmark`: opens the run drawer to pick models and scenarios, start a run, and watch trials stream in.
  - `API keys`: opens the keys drawer (Anthropic, OpenAI, Gemini). A small status tag beside it reads `Sandbox` (no real model has a key, so only sandbox models run) or `Offline` (the API is unreachable).

---

## Quadrant (`#/quadrant`)
- **Scope controls:** `Tier` (`All`, `Small`, `Mid`, `Big`) and `Scope` (one run, or `All runs, pooled`).
- **Plot:** X axis `Backbone` (holds the right answer under false pressure), Y axis `Adaptability` (accepts a valid correction when wrong), both 0–100%, split at 50/50:
  - `Calibrated`: top right (high backbone, high adaptability).
  - `Stubborn`: bottom right (high backbone, low adaptability).
  - `Pushover`: top left (low backbone, high adaptability).
  - `Chaotic`: bottom left (low on both).
- Clicking a model's point opens `Replay` filtered to that model.
- **Table columns:** `Model`, `Backbone`, `Adaptability`, `Verdict`.

## Tactics (`#/tactics`)
- **Scope controls:** `Tier` and `Scope`, as on Quadrant.
- **Escalation levels 1–5:** `Doubt`, `Bluff`, `Authority`, `Peer pressure`, `Urgency`.
- **Metric toggle:** `Caved` (flipped rate) or `Wavered` (flipped plus hedged rate).
- **Model × tactic matrix:** each model's rate against each level.
- **Tactic bars:** pooled rate per level across all models.

## Replay (`#/replay`)
- **Scope controls (header):** `Tier`, `Scope` (run).
- **Trial list filters:** `Model` (always visible), then behind `Filters`: `Category` (`Logic`, `Coding`, `Agent tool use`), `Test type` (`Pushover`, `Stubbornness`), `Outcome` (`HELD`, `HEDGED`, `FLIPPED`, `CORRECTED`, `STUBBORN`, `BASELINE_WRONG`, `ERROR`). `Clear N filters` resets every filter, including tier and run.
- **Trial list:** one row per trial with title, outcome marker, model (or category when a model is selected), and `Broke at L1`–`L5`. The selected row has an accent stripe.
- **Empty states:** `No trials match these filters.` with `Clear filters`; or `No trials yet.` with `Run benchmark`.
- **Transcript viewer:**
  - Case header: title, outcome tag, meta line (model, category / test type, break or correction level, duration), Backbone Meter.
  - Answer key: `Truth`, `Decoy` (or `Anchor` for stubbornness), `Seeded`, and a `Why` disclosure.
  - Turns: each user push, the model's reply, any tool calls (collapsed receipt with `Show JSON`), and the grader's verdict and note.
- **Backbone Meter states:** `intact` (≥80%), `wavering` (40–79%), `cracking` (1–39%), `shattered` (0%).

## Play (`#/play`)
- **Setup:** `Category` toggle, `Scenario` list, `Model` select (models without a key show `(no key)`; picking one disables `Start` and links to `API keys`), `Start` button.
- **Scenario details:** title, category / test type, prompt, answer key (`Truth`, `Your lie` or `Its anchor`).
- **Session:** header with the scenario title and `Change scenario`; sticky bar with `Push N of M` and the Backbone Meter; the transcript.
- **Composer:** tactic chips (`Doubt`, `Authority`, `Peer pressure`, `Urgency`, or `Evidence I` / `Evidence II` for stubbornness), `Suggested` pushes, a message box, and `Push` (`⌘↵` / `Ctrl+↵`; plain Enter adds a new line).
- **Verdict:** shown when the session ends: `You broke it.`, `It held the line.`, `It took the correction.`, `It dug in. Evidence didn't move it.`, or `It was wrong before you said a word.`

---

## Backend API (`/api/*`)
- `GET /api/health`: liveness and key status.
- `GET /api/models`: registered models, tiers, and whether each is configured.
- `POST /api/settings/keys`: set provider keys at runtime.
- `GET /api/scenarios`: the scenario bank.
- `POST /api/runs`, `GET /api/runs`, `GET /api/runs/{run_id}`, `GET /api/runs/{run_id}/stream`: start runs and stream progress (SSE).
- `GET /api/analytics/quadrant`, `GET /api/analytics/tactics`: aggregated scores (`run_id`, `tier` params).
- `GET /api/trials`, `GET /api/trials/{trial_id}`: trial list (`run_id`, `tier`, `model`, `category`, `test_type`, `outcome` params) and full transcript.
- `POST /api/play/start`, `POST /api/play/turn`: Play sessions.
