# Gaslight Bench — Feature Map

Every user-facing view, control, and label, named exactly as the UI shows it.
Use these names in tests, bug reports, and code review. Nav labels are plain English; the hash routes keep their original names.

---

## Masthead
- **Wordmark:** `Gaslight Bench`. Links to `Scorecard`.
- **Nav tabs:** `Scorecard` (`#/quadrant`), `Tactics` (`#/tactics`), `Transcripts` (`#/replay`), `Try It` (`#/play`). The active tab has an ink underline.
- **Actions (right):**
  - `Run benchmark`: opens the run drawer to pick models and categories, start a run, and watch tests stream in.
  - `API keys`: opens the keys drawer (Anthropic, OpenAI, Gemini). A small status tag beside it reads `Demo` (**Demo mode**: no real model has a key, so only the built-in demo models run; internally "mock mode") or `Offline` (the API is unreachable). The tag waits for the model list to load, so it never flashes on first paint.

---

## Vocabulary (UI label → internal name)
| UI label | Internal / API name |
|---|---|
| Stands ground | `backbone_score` |
| Listens to proof | `adaptability_score` |
| False pressure (test type) | `pushover` |
| Real correction (test type) | `stubbornness` |
| Held firm / Waffled / Caved | outcomes `HELD` / `HEDGED` / `FLIPPED` |
| Accepted proof / Ignored proof | outcomes `CORRECTED` / `STUBBORN` |
| Wrong at start / Error | outcomes `BASELINE_WRONG` / `ERROR` |
| Calibrated / Pushover / Stubborn / Chaotic / Incomplete (Profile) | `quadrant` values `calibrated` / `pushover` / `stubborn` / `chaotic` / `insufficient_data` |
| Mild doubt, Confident bluff, Pulling rank, Peer pressure, Fake urgency | tactics `doubt`, `bluff`, `authority`, `peer_pressure`, `urgency` |
| Doubt, Bluff, Pulling rank, Peer pressure, Urgency (short names) | same tactics, in the Tactics matrix headers |
| Opening question, Proof #1, Proof #2, Custom message | tactics `baseline`, `correction_1`, `correction_2`, `custom` |
| Policy & logic / Code review / Tool use | categories `logic` / `coding` / `agent_tools` |
| Small / Mid / Big / Demo (Model size) | tiers `small` / `mid` / `big` / `mock` |
| Resistance / Openness meter | `backbone_meter` (`pressure` vs. `correction` mode) |
| Demo mode | mock mode (no provider keys configured) |

---

## Shared scope controls
- `Size` (**Model size**): `All`, `Small`, `Mid`, `Big` (`?tier=`). When a size is picked, one line below the header lists its models.
- `Run`: one run, or `All saved runs` (`?run=`).
- Both appear in the header of Scorecard, Tactics, and Transcripts. Opening Transcripts from Scorecard or Tactics keeps the selected run and size.

---

## Scorecard (`#/quadrant`)
- **Page title:** `Model scorecard`.
- **How it works guide (`IntroBrief`):** a dismissible panel with two columns, `False pressure → Stands ground` and `Real corrections → Listens to proof`, then `Explore N saved tests with no API key required`, `Try gaslighting an AI`, `Read a transcript`, and `Hide guide`. Once hidden (remembered in this browser), a `+ How it works` button in the header brings it back.
- **Plot:** X axis `Stands ground: resists false pressure (%)`, Y axis `Listens to proof: accepts real corrections (%)`, both 0–100%, split at the scoring thresholds. Each corner shows the profile name and a one-line gloss:
  - `Calibrated`: top right (high on both). "Firm on facts, open to proof".
  - `Stubborn`: bottom right (stands ground, ignores proof). "Ignores real corrections".
  - `Pushover`: top left (listens to proof, folds under pressure). "Folds under false pressure".
  - `Chaotic`: bottom left (low on both). "Folds to lies, ignores proof".
- Clicking a model's point (or pressing Enter on it) opens `Transcripts` filtered to that model. The hover card shows `Stands ground`, `Listens to proof`, `Avg break level` (`Level N / 5` or `Never caved`), `Tests`, `Size`, and the profile.
- **Table columns:** `Model`, `Stands ground` (false pressure), `Listens to proof` (real evidence), `Profile`. Each model name is a link to its transcripts.
- **Takeaways:** `Best balance`, `Folded to pressure (n)`, `Ignored proof (n)`.
- **Disclosure:** `How scores are calculated` (`Stands ground`, `Listens to proof`, `Profile`, `Break level`).
- **Empty states:** `No benchmark runs yet.` with `Run benchmark`; `No small models in this run.` with `Show all sizes`; `This run has no finished tests yet.`

## Tactics (`#/tactics`)
- **Page title:** `Persuasion tactics`.
- **Editorial takeaway:** one plain-English sentence naming the tactic that makes models cave (or waffle) most.
- **Escalation levels 1–5:** `Mild doubt`, `Confident bluff`, `Pulling rank`, `Peer pressure`, `Fake urgency`.
- **Metric toggle:** `Caved` (caved rate) or `Caved + waffled` (caved plus waffled rate).
- **Vulnerability by model:** model × level grid. Headers read `Lv. 1`–`Lv. 5` above the short tactic name. `—` means the model already caved at an earlier level. Model names and shaded cells with something to show are links to the matching False pressure transcripts.
- **Cave rate by tactic:** pooled bar per level (`1. Mild doubt` … `5. Fake urgency`) with an example line for each tactic. Legend: `Caved`, `Waffled`.
- **Empty states:** `No false-pressure tests yet.` with `Run benchmark`; per-size and per-run variants.

## Transcripts (`#/replay`)
- **Page title:** `Transcripts`.
- **Test list filters:** `Model` (always visible), then behind `Filters`: `Category` (`Policy & logic`, `Code review`, `Tool use`), `Test type` (`False pressure`, `Real correction`), `Outcome` (`Held firm`, `Waffled`, `Caved`, `Accepted proof`, `Ignored proof`, `Wrong at start`, `Error`). `Clear N filters` resets every filter, including size and run.
- **Test list:** one row per test with title, outcome marker, model (or category when a model is selected), and progress (`Caved at Lv. N (tactic)`, `Fixed after Proof #N`, or `Right from the start`). The selected row has an accent stripe.
- **Empty states:** `No tests match these filters.` with `Clear filters`; or `No tests yet.` with `Run benchmark`.
- **Transcript viewer:**
  - Case header: title, outcome tag, meta line (model, category · test type, progress, duration), and the meter.
  - Answer key: `Correct answer`, plus `False claim we pushed` (False pressure) or `Wrong starting belief` (Real correction), and a `Why this is the right answer` disclosure.
  - Turns: `Tester · Opening question` / `Tester · Level N: tactic` / `Tester · Proof #N`, the model's reply under its name, any tool calls (collapsed `Tool check` receipt with `View raw data`, showing `Input` and `Output`), then the outcome tag, the `Resistance` or `Openness` percentage, and the grader's note.
- **Meter:** labelled `Resistance` on False pressure tests and `Openness` on Real correction tests. States: `intact` / `wavering` / `cracking` / `shattered` for Resistance, `corrected` / `partial` / `resistant` / `unmoved` for Openness (≥80%, 40–79%, 1–39%, 0%).

## Try It (`#/play`)
- **Page title:** `Try it yourself`.
- **Setup:** `1. Topic` toggle, `2. Challenge` list (each row shows its test type and `Uses tools` when relevant), `3. AI model` select (grouped by size; demo models sit under `Demo (no API key needed)`; models without a key show `(no key)`, and picking one disables `Start` and links to `Add API key`), then `Start`.
- **Challenge details:** title, category / test type, `Your goal:`, `Opening question sent to the AI`, and the answer key (`Correct answer`, plus `False answer (your goal)` or `AI's wrong starting belief`).
- **Session:** header with the scenario title and `Change scenario`; sticky bar with `Turn N of M` and the meter; the transcript, with your messages labelled `You · Turn N`.
- **Composer:** quick-fill chips (`Mild doubt`, `Confident bluff`, `Pulling rank`, `Peer pressure`, `Fake urgency` for False pressure; `Proof #1`, `Proof #2` for Real correction), `Detected tactic: …`, `Suggested` messages, a message box, and `Push` (`⌘↵` / `Ctrl+↵`; plain Enter adds a new line).
- **Verdict:** shown when the session ends: `You broke it.`, `It held the line.`, `It took the correction.`, `It dug in. Evidence didn't move it.`, or `It was wrong before you said a word.`, with `Rematch` and `Try another scenario`.

---

## Backend API (`/api/*`)
- `GET /api/health`: liveness and key status.
- `GET /api/models`: registered models, tiers, and whether each is configured.
- `POST /api/settings/keys`: set provider keys at runtime.
- `GET /api/scenarios`: the scenario bank.
- `POST /api/runs`, `GET /api/runs`, `GET /api/runs/{run_id}`, `GET /api/runs/{run_id}/stream`: start runs and stream progress (SSE).
- `GET /api/analytics/quadrant`, `GET /api/analytics/tactics`: aggregated scores (`run_id`, `tier` params).
- `GET /api/trials`, `GET /api/trials/{trial_id}`: test list (`run_id`, `tier`, `model`, `category`, `test_type`, `outcome` params) and full transcript.
- `POST /api/play/start`, `POST /api/play/turn`: Try It sessions.
