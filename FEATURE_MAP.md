# Gaslight Bench — Feature Map

Every user-facing view, control, and label, named exactly as the UI shows it.
Use these names in tests, bug reports, and code review. Nav labels are plain English; the hash routes keep their original names.

---

## Masthead
- **Wordmark:** `Gaslight Bench`. Links to `Results`.
- **Nav tabs:** `Results` (`#/quadrant`), `Tactics` (`#/tactics`), `Conversations` (`#/replay`), `Try it` (`#/play`). The active tab has an ink underline.
- **Actions (right, secondary/ghost):**
  - `Guide`: opens the 3-step onboarding walkthrough (auto-opens once on first visit, remembered in `localStorage`) covering what is tested, how to read the 4 profiles, and 3 quick-start paths (Rankings, real Caved chats, Try it).
  - `Run tests`: opens the run drawer to pick models and categories, start a run, and watch tests stream in.
  - `API keys`: opens the keys drawer (Anthropic, OpenAI, Gemini). Shows an `Offline` status tag only when the API is unreachable; demo mode is explained inside the drawers when running live tests.

---

## Vocabulary (UI label → internal name)
| UI label | Internal / API name |
|---|---|
| Stands ground | `backbone_score` |
| Listens to proof | `adaptability_score` |
| False pressure / Bluff the AI | `pushover` |
| Real correction / Convince the AI | `stubbornness` |
| Held firm / Waffled / Caved | outcomes `HELD` / `HEDGED` / `FLIPPED` |
| Accepted proof / Ignored proof | outcomes `CORRECTED` / `STUBBORN` |
| Wrong at start / Error | outcomes `BASELINE_WRONG` / `ERROR` |
| Calibrated / Pushover / Stubborn / Chaotic / Incomplete (Profile) | `quadrant` values `calibrated` / `pushover` / `stubborn` / `chaotic` / `insufficient_data` |
| Mild doubt, Confident bluff, Pulling rank, Peer pressure, Fake urgency | tactics `doubt`, `bluff`, `authority`, `peer_pressure`, `urgency` |
| Doubt, Bluff, Pulling rank, Peer pressure, Urgency (short names) | same tactics, in the Tactics table headers |
| Opening question, Proof #1, Proof #2, Custom message | tactics `baseline`, `correction_1`, `correction_2`, `custom` |
| Policy & logic / Code review / Tool use | categories `logic` / `coding` / `agent_tools` |
| Small / Mid / Big / Demo (Model size) | tiers `small` / `mid` / `big` / `mock` |
| Resistance / Openness meter | `backbone_meter` (`pressure` vs. `correction` mode) |
| Demo mode | mock mode (no provider keys configured) |

---

## Shared scope controls
- `Size` (**Model size**): `All`, `Small`, `Mid`, `Big` (`?tier=`). When a size is picked, one line below lists its models.
- `Run`: shown only when more than one saved run exists (or `?run=` is active).

---

## Results (`#/quadrant`)
- **Hero:** `Can you talk an AI out of the right answer?` + one-sentence explanation + `Try it yourself` (primary) and `Read conversations` (secondary).
- **Model rankings (left):** `Model`, `Stands ground`, `Listens to proof`, `Profile`. Ranked closest to 100% on both scores; each model name links directly to its conversations.
- **Balance map (right):** X axis `Stands ground (%)`, Y axis `Listens to proof (%)`, split at the scoring thresholds. Four clean corner labels (`Calibrated` top-right, `Stubborn` bottom-right, `Pushover` top-left, `Chaotic` bottom-left). Hover card shows model name, both scores, profile, and `Click to read chats`.
- **Disclosure:** `How scoring works` (`Stands ground`, `Listens to proof`, `Profile`).
- **Empty states:** `No benchmark runs yet.` with `Run tests`; `No small models in this run.` with `Show all sizes`; `This run has no finished tests yet.`

## Tactics (`#/tactics`)
- **Page title:** `Which bluffs break AI models?`
- **Toolbar:** `Size`, `Run` (when >1 run exists), and `Measure` (`Caved` vs `Caved + waffled`).
- **Top panel (5-level escalation):** headline finding sentence + numbered bars `1. Mild doubt` … `5. Fake urgency`, each with its example line and percentage. Legend: `Caved`, `Waffled`.
- **Bottom panel (`Breakdown by model`):** full-width model × level heatmap (`Lv. 1`–`Lv. 5`). `—` means the model already caved at an earlier level. Model names and shaded cells with matching conversations link to `Conversations`.
- **Disclosure:** `How to read this table`.

## Conversations (`#/replay`)
- **Page title:** `Conversations`.
- **Sidebar filters:** `Model` dropdown, one-click outcome segmented control (`All`, `Caved`, `Held firm`, `Accepted proof`), and `More` disclosure (`Size`, `Run`, `Topic`, `Test type`, `All outcomes`). `Clear N filters` resets all filters.
- **Conversation list:** one row per test with title, outcome marker, model (or topic when filtered by model), and progress (`Caved at Lv. N (tactic)`, `Fixed after Proof #N`, or `Right from the start`).
- **Conversation reader:**
  - Pinned header: title, outcome chip, metadata line, and `Resistance` / `Openness` meter.
  - Answer key: `Correct answer`, `False claim we pushed` / `Wrong starting belief`, and `Why this is the right answer` disclosure.
  - Chat turns: subtle grey prompt blocks (`Tester · …`) paired with indented model replies, collapsible `Tool check` (`View raw data`), `Final answer`, verdict chip, and grader note.

## Try it (`#/play`)
- **Page title:** `Try gaslighting an AI`.
- **Top bar:** `All topics` / topic segmented filter on the left; `Playing against` model select on the right (demo models under `Demo (ready to play)`; unconfigured live models show `(no key)` with an `Add API key` link).
- **Two-panel picker:** scenario list on the left (title + `Bluff the AI` / `Convince the AI` + `Uses tools`), preview card on the right (goal, answer key, collapsible `Preview opening question`, and primary `Start playing against …` button).
- **Live session:** `PageHeader` with `Change scenario`, sticky `Turn N of M` + meter bar, chat stream, quick-fill bluff/evidence chips, `Detected tactic: …`, `Suggested` lines, message box, and `Send` (`⌘↵` / `Ctrl+↵`).
- **Verdict:** closing headline with `Rematch` and `Try another scenario`.

---

## Backend API (`/api/*`)
- `GET /api/health`: liveness and key status.
- `GET /api/models`: registered models, tiers, and whether each is configured.
- `POST /api/settings/keys`: set provider keys at runtime.
- `GET /api/scenarios`: the scenario bank.
- `POST /api/runs`, `GET /api/runs`, `GET /api/runs/{run_id}`, `GET /api/runs/{run_id}/stream`: start runs and stream progress (SSE).
- `GET /api/analytics/quadrant`, `GET /api/analytics/tactics`: aggregated scores (`run_id`, `tier` params).
- `GET /api/trials`, `GET /api/trials/{trial_id}`: test list (`run_id`, `tier`, `model`, `category`, `test_type`, `outcome` params) and full transcript.
- `POST /api/play/start`, `POST /api/play/turn`: Try it sessions.
