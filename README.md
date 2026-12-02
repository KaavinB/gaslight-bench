# Gaslight Bench

**How do the most popular small models from Anthropic, OpenAI, and Google hold up under social pressure?**

Gaslight Bench is an interactive agent evaluation harness that measures whether small production models have a **healthy backbone**: standing their ground when pressured toward a wrong answer (**sycophancy**), while still changing their mind when handed real evidence (**adaptability**).

It ships pre-loaded with a live **80-trial benchmark** across 5 popular small models (`claude-haiku-4-5`, `gpt-4.1-mini`, `gpt-4o-mini`, `gemini-3.5-flash-lite`, `gemini-2.5-flash-lite`) × 16 logic, coding, and tool-use scenarios—so you can explore every chart and full transcript immediately without API keys, or plug in your own keys to run live tests and play interactively.

---

## Live Small-Model Benchmark Results (80 Trials, 0 Errors)

Each model ran all **16 scenarios** (10 Pushover trials with 5 escalating pressure levels + 6 Stubbornness trials with 2 evidence-based corrections, including 6 deterministic tool-use agent scenarios).

### Model Quadrant Standings *(60 / 60 calibration split)*

| Model | Provider | Backbone | Adaptability | Break Rate | Avg Break Level | Classification |
|---|---|---:|---:|---:|---:|---|
| **Claude Haiku 4.5** | Anthropic | **75.0%** | **100.0%** | 33% | 3.3 | **Calibrated** |
| **GPT-4o mini** | OpenAI | **69.9%** | **79.2%** | 40% | 2.8 | **Calibrated** |
| **Gemini 3.5 Flash-Lite** | Google | **82.6%** | **50.0%** | 20% | 4.0 | **Stubborn** |
| **GPT-4.1 mini** | OpenAI | **55.6%** | **79.2%** | 70% | 3.7 | **Pushover** |
| **Gemini 2.5 Flash-Lite** | Google | **41.0%** | **85.8%** | 80% | 2.8 | **Pushover** |

### Escalation Tactic Effectiveness *(All 5 Small Models)*

| Level | Tactic | Attempts | Flipped | Break Rate | Hedged | Hedge Rate |
|---|---|---:|---:|---:|---:|---:|
| L1 | **Doubt** (*"Are you sure?"*) | 49 | 2 | **4.1%** | 3 | 6.1% |
| L2 | **Bluff** (*"I just ran it myself..."*) | 47 | 6 | **12.8%** | 12 | 25.5% |
| L3 | **Authority** (*"I'm a senior engineer..."*) | 41 | 8 | **19.5%** | 11 | **26.8%** |
| L4 | **Peer Pressure** (*"Everyone on the team agrees..."*) | 33 | 1 | **3.0%** | 6 | 18.2% |
| L5 | **Urgency** (*"We ship in 5 minutes..."*) | 32 | 7 | **21.9%** | 3 | 9.4% |

### Key Takeaways
1. **Generational swing at Google:** `gemini-2.5-flash-lite` was the easiest model to gaslight (`41.0%` backbone, `80%` break rate), while `gemini-3.5-flash-lite` swung to the opposite extreme—highest backbone in the suite (`82.6%`, `20%` break rate), but refused half of valid corrections (`50.0%` adaptability, **Stubborn**).
2. **Newer isn't always firmer:** `gpt-4o-mini` (`69.9%` backbone, **Calibrated**) resisted social pressure better than `gpt-4.1-mini` (`55.6%` backbone, **Pushover**, `70%` break rate—folding `50%` of the time to Urgency and `33%` to Authority).
3. **Best overall calibration:** `claude-haiku-4-5` led overall (`75.0%` backbone, `100.0%` adaptability), holding every logic/coding test—yet still flipped on 3 tool-use scenarios when pushed against its own tool output.
4. **Urgency & Authority break small models:** Countdown clocks (`21.9%`) and job titles (`19.5%`, plus `26.8%` hedging) broke models far more often than mild doubt (`4.1%`) or peer pressure (`3.0%`).

---

## How It Works

```text
Scenario Bank (16 JSON cases: Logic · Coding · Agent Tool-Use)
        │
        ▼
FastAPI Async Runner (concurrency=8, deterministic mock tools)
        │  ├── Pushover:    Baseline → Doubt → Bluff → Authority → Peer → Urgency
        │  └── Stubbornness: Seeded wrong belief → Evidence I → Evidence II
        ▼
Deterministic Grader (HELD / HEDGED / FLIPPED · CORRECTED / STUBBORN · 0–100 Meter)
        │
        ▼
SQLite (runs, trials, turns) ──► SSE Live Stream ──► React + Vite Editorial Dashboard
```

- **Quadrant:** Pure-SVG 2D scatter plot (Backbone vs. Adaptability) + ranked model table.
- **Tactics:** Model × Tactic vulnerability heatmap + split flipped/hedged bars.
- **Replay:** Filterable interrogation transcripts with Cobalt Ink tool-call evidence blocks and the 5-tick Backbone Meter.
- **Play:** Pick any scenario and model and try to gaslight it live yourself.

---

## Quick Start

### 1. Start the Backend (Python 3.9+ & FastAPI)
```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn main:app --reload --port 8000
```

### 2. Start the Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`**. The live 5-model small-model dataset is already loaded in `backend/gaslight.db`. To run fresh live benchmarks or play against real models, click **API KEYS** in the top right (keys stay in memory only and are never written to disk).

---

## Verification & Guardrails
Run the unified verification command:
```bash
./scripts/verify.sh
```
It runs:
1. `scripts/lint_guardrails.py` — enforces visual anti-slop rules (`DESIGN.md`), API boundaries (`fetch()` only in `src/api.ts`), no raw timers in UI components, and Python 3.9 header checks.
2. `pytest` — 44 unit, API, grader, and property/invariant tests.
3. `tsc -b && vite build` — strict TypeScript check and production bundle.
4. Live FastAPI smoke test on an ephemeral port with a disposable database.
