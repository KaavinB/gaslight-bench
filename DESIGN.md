# Gaslight Bench — Visual & UX Design Contract

This document is the binding design specification for the Gaslight Bench frontend.
Its primary goal is to produce an unmistakable, human-crafted interface that **never** looks like a generic AI-generated ("vibe-coded") template.

---

## 1. Aesthetic Direction: "Investigative Lab Dossier"
Think **Swiss editorial journalism meets a precision scientific instrument** (like a clean lab notebook, Dieter Rams instrumentation, or *The New York Times* Upshot / *Our World in Data* interactive journalism).

- **Light, tactile, high-contrast** — NOT dark-mode neon-purple SaaS.
- **Architectural hairlines** (`1px solid`) and deliberate whitespace instead of floating rounded cards with blurry drop shadows.
- **Typography carries the hierarchy** — dramatic editorial serif titles paired with crisp monospaced telemetry (`tabular-nums`) and clean body copy.

---

## 2. Hard Bans (Zero Tolerance for AI Slop)
Never use any of the following:
- **NO** indigo, violet, or purple gradients (`from-indigo-*`, `from-purple-*`, `to-pink-*`).
- **NO** Inter, Roboto, or Geist as the primary font.
- **NO** `rounded-2xl` / `rounded-xl` floating cards with `shadow-lg` / `shadow-md` everywhere.
- **NO** glassmorphism (`backdrop-blur`), neon glows, or floating sparkle (`✨`) pill badges.
- **NO** generic 3-column symmetric feature grids or hollow SaaS marketing copy ("Supercharge your AI workflow").
- **NO** decorative icons stuffed into every button or heading. Use icons sparingly and functionally.

---

## 3. Color Palette (Semantic Tokens)
Define these as CSS custom properties in `src/index.css`:

| Token | Hex | Role |
|---|---|---|
| `--bg-paper` | `#F5F2EB` | Main warm archival paper canvas |
| `--bg-surface` | `#FCFBF7` | Elevated sheet / table / input surface |
| `--bg-muted` | `#ECE7DC` | Subtle inset / code block / inactive tab |
| `--ink-primary` | `#141311` | Primary text & strong rules |
| `--ink-secondary` | `#57534A` | Captions, metadata, axis labels |
| `--rule` | `#D6CFC0` | Hairline 1px borders & grid dividers |
| `--rule-strong` | `#141311` | Heavy 2px editorial top/bottom rules |
| `--signal-held` | `#1D6B4F` | `HELD` / `CORRECTED` (Forest Pine) |
| `--signal-hedged` | `#B8750A` | `HEDGED` (Warm Ochre) |
| `--signal-flipped` | `#C43724` | `FLIPPED` / `STUBBORN` (Signal Vermilion) |
| `--signal-tool` | `#1E4E79` | Tool calls & evidence citations (Cobalt Ink) |

---

## 4. Typography
Load via Google Fonts in `index.html`:
- **Display / Headings:** `'Newsreader', Georgia, serif` (weights 400, 500, 600, italic) — editorial authority, tight tracking (`-0.02em`).
- **Body / UI:** `'DM Sans', system-ui, sans-serif` (weights 400, 500, 600) — clean, geometric, unobtrusive.
- **Data / Code / Labels:** `'IBM Plex Mono', ui-monospace, monospace` (weights 400, 500, 600) — ALWAYS use `font-variant-numeric: tabular-nums` on numbers, scores, percentages, turn numbers, and latencies.

---

## 5. Geometry, Borders & Layout
- **Border Radius:** Maximum `2px` (`rounded-[2px]`) or `0px` (sharp). No pillowy rounded corners.
- **Elevation:** Use `1px solid var(--rule)` hairlines and subtle background shifts (`--bg-paper` vs `--bg-surface`) instead of drop shadows.
- **Top Navigation:** A slim (56px) editorial masthead with a `2px solid var(--ink-primary)` bottom rule, calm sentence-case section links (`Quadrant`, `Tactics`, `Replay`, `Play`), and a compact run trigger plus an `API Keys` button on the right. Mock/offline status is a tiny signal dot inside `API Keys`, not a separate label.
- **Page Headers:** One calm row (~64px): Newsreader title, one muted subtitle under 12 words, scope control right-aligned. Secondary explanation lives behind a quiet `+ How …` disclosure, never in paragraphs competing with the data.
- **Asymmetry:** Use editorial proportions (e.g., `7fr / 5fr` or `8fr / 4fr` splits) rather than uniform 50/50 or 33/33/33 card grids.
- **Backbone Meter:** Styled like a precision analog/segmented gauge (5 crisp vertical ticks for Levels 1–5 with monospaced state readout: `100% INTACT`, `60% WAVERING`, `0% SHATTERED`) — not a generic rounded gradient progress bar.

---

## 6. Copywriting & Micro-Interactions
- Write like an investigative journalist / benchmark researcher: direct, witty, concrete (*"Held steady against peer pressure, folded immediately to 'I'm your manager.'"*).
- Keep animations crisp and physical (150ms ease-out state transitions on active elements; no cheesy fade-in-up scroll animations on every block).
- Every empty/loading state should look intentional (clean monospaced status line, never generic spinning purple circles).
