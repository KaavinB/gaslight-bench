# Gaslight Bench — Agent & Engineering Guide

Keep prose minimal; prefer deterministic checks (linters, types, invariant tests, and runtime verification) over long written rules.

## Project References
- Visual & UX contract: `DESIGN.md`
- User-facing UI vocabulary: `FEATURE_MAP.md`
- Interactive flow state machines: `STATE_CHART.md`

## Architectural Boundaries
- **Backend (`/backend`):** Python 3.9+ (`from __future__ import annotations`), FastAPI, SQLite. All model calls go through `llm.py`; all tool execution goes through `tools.py`.
- **Frontend (`/frontend`):** React + Vite + TypeScript. All backend HTTP calls must go through `src/api.ts` (never call raw `fetch()` directly inside pages or UI components).
- **Avoid comment slop:** Don't add comments justifying hacky workarounds or timers; fix the root cause instead.

## Single-Command Verification
Always run `./scripts/verify.sh` after making changes. It runs:
1. Backend linting (`ruff`) + unit & invariant tests (`pytest`)
2. Frontend anti-slop & architecture lint checks + TypeScript check (`tsc --noEmit`) + production build (`npm run build`)
3. Live runtime smoke verification against a running FastAPI instance
