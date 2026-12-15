# Gaslight Bench — Visual & UX Design Contract

The binding visual spec for the frontend. Tokens live in `frontend/src/index.css`; shared components live in `frontend/src/components/primitives.tsx`. Use them; don't restyle per view.

---

## 1. Aesthetic Direction: "Calibration Rig"
A cool-neutral measuring instrument. The interface is the bench; the models are the thing under test.

- **Color is data.** The UI itself is monochrome ink on cool grey. The only non-data hue is one cobalt accent for interaction (links, primary buttons, focus, the active list item). Green, amber, and magenta appear only when they encode a verdict.
- **Panels, not boxes.** Content sits on white `--surface` panels lifted off the `#F2F4F3` `--canvas` by value contrast alone: no decorative outer borders, no shadows, no panel inside a bordered panel.
- **Rules are structural.** A 1px `--rule` line separates list rows, table rows, and a sticky header from the content scrolling under it. It never frames a panel for decoration.
- **Typography carries hierarchy.** Condensed display headings, plain sentence-case UI text, and a mono face reserved for machine output.

---

## 2. Hard Bans
Both waves of generic AI styling are out.

**First wave (SaaS template):**
- Indigo/violet/purple or pink gradients (`from-indigo-*`, `from-purple-*`, `to-pink-*`), neon glows.
- Inter, Geist, Roboto, or Space Grotesk as a primary face.
- Glassmorphism (`backdrop-blur`).
- Pillowy corners (`rounded-xl`, `rounded-2xl`, `rounded-3xl`) and floating drop shadows (`shadow-md` and up).
- Sparkle emojis, icon-in-every-button, hollow marketing copy, symmetric three-card feature grids.

**Second wave ("anti-slop" slop):**
- Warm oatmeal/cream paper (`#F5F2EB`, `#F4F1EA`) with terracotta/vermilion accents (`#C43724`).
- High-contrast editorial serifs (Newsreader, Instrument Serif, Playfair) as a stand-in for taste.
- Italic-word wordmarks and any italic styling used for emphasis or flavor.
- Uppercase, letter-spaced kicker labels (`.label`) stacked above every heading.
- Fake dark terminals, blinking cursors, `ERR`/`TRY ›`/`>` CLI prefixes on ordinary UI text.
- Decorative colored left-border stripes on cards or callouts. (A 3px accent stripe marking the *selected* list row is functional and allowed.)
- Box-within-a-box: a bordered pane nested in a bordered wrapper.
- Hardcoded hex utilities (`bg-[#…]`, `text-[#…]`, `border-[#…]`). Use tokens.
- `tabular-nums` on a monospace font (mono digits are already fixed-width).

---

## 3. Color Palette
Contrast ratios are WCAG 2.x against the listed background.

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `--canvas` | `#F2F4F3` | Page background | — |
| `--surface` | `#FFFFFF` | Panels, inputs, drawers | — |
| `--sunken` | `#ECEEEB` | Inset wells: answer key, segmented-control track | — |
| `--ink` | `#16191D` | Primary text | 17.6:1 on surface, 15.1:1 on sunken |
| `--ink-2` | `#4F5862` | Secondary text, labels, metadata | 7.2:1 on surface, 6.2:1 on sunken |
| `--rule` | `#DDE1E3` | 1px structural dividers | non-text |
| `--control` | `#7D868F` | Input and secondary-button borders | 3.7:1 on surface (≥3:1 for UI components) |
| `--accent` | `#2A4BD7` | Links, primary buttons, focus ring, selected row stripe | 6.8:1 on surface |
| `--accent-hover` | `#213CB0` | Hover state of accent | — |
| `--accent-tint` | `#EEF1FD` | Selected list row background | — |
| `--held` | `#0F7A4D` | `HELD`, `CORRECTED`, `CALIBRATED` | 5.4:1 on surface |
| `--held-tint` | `#E7F4ED` | Held chip background | 4.8:1 with `--held` |
| `--hedged` | `#9A6100` | `HEDGED`, `CHAOTIC` | 5.1:1 on surface |
| `--hedged-tint` | `#FBF1DF` | Hedged chip background | 4.6:1 with `--hedged` |
| `--flipped` | `#C2185B` | `FLIPPED`, `STUBBORN`, `PUSHOVER`, errors | 5.9:1 on surface |
| `--flipped-tint` | `#FCE8EF` | Flipped chip background | 5.0:1 with `--flipped` |

Rules:
- **Never put `--hedged` text on `--sunken`** (4.41:1). Use `--surface`, `--canvas`, or `--hedged-tint`. List-row hover uses `--canvas` for this reason.
- **Verdicts never rest on hue alone.** `HELD` is a solid circle, `HEDGED` a diamond, `FLIPPED` a hollow ring (`SignalShape` / `OutcomeMark`), and every chip carries the verdict word. Red/green colorblind users can tell `HELD` from `FLIPPED` by shape.

---

## 4. Typography
Loaded from Google Fonts in `frontend/index.html`.

- **Archivo** (variable width and weight).
  - Headings (`h1`–`h3`, `.font-display`): width axis `75` (condensed), semibold, slight negative tracking.
  - UI and body: width `100`, sentence case. Labels are plain `text-[13px] font-medium text-ink-2`, not uppercase kickers.
  - Numbers in prose and tables: `.num` (proportional face, tabular figures).
- **Red Hat Mono**: strictly machine output and verdicts. Model IDs, tool call signatures, JSON, ground-truth/decoy answers, verdict tags (`HELD`, `FLIPPED`). No `tabular-nums` on mono.
- **12px floor.** No 8–11px micro-text anywhere.

---

## 5. Geometry, Radius Scale & Spacing

| Element | Radius | Utility |
|---|---|---|
| Panel (white surface on canvas), drawer edge, answer-key well | 8px | `rounded-panel` |
| Segmented control, outer track | 6px | `rounded-seg` |
| Segmented control segment, button, input, select, textarea | 4px | `rounded-ctrl` |
| Verdict chip | 3px | `rounded-chip` |
| Tables, charts, plot frames | 0px | — |

- **Masthead:** `--masthead-h` (56px), white, one `--rule` bottom line. Nav tabs are sentence case; the active tab gets a 2px ink underline. Anything sticky below the masthead offsets with `top-[var(--masthead-h)]`; viewport-height layouts subtract `var(--masthead-h)`, never a hardcoded pixel total.
- **Panel padding:** `p-5 sm:p-6`. Separate panels with gap (`gap-4`/`gap-6`), not borders.
- **Selected list row:** `border-l-[3px] border-l-accent bg-accent-tint`, identical in Replay and Play.
- **Backbone Meter:** five ascending ticks (20% each) plus a mono percentage and a state word (`intact`, `wavering`, `cracking`, `shattered`). Not a gradient progress bar.
- **Asymmetric splits** (`5fr / 7fr`, `320px / 1fr`) over uniform card grids.

---

## 6. Copywriting & Accessibility
- **Concrete domain copy.** Say what happened: "Broke at L3 (Authority)", "No trials match these filters.", "Add an OpenAI key in API keys to test this model." No hype, no rule-of-three filler.
- **Punctuation:** at most one em dash per sentence, usually zero. Prefer a period or a colon.
- **No fake CLI prefixes.** Errors read "Error: …", suggestions are plain text, buttons say what they do (`Push`, `Start`, `Run benchmark`).
- **Empty states distinguish cause.** Filtered-to-nothing offers "Clear filters"; an empty database offers "Run benchmark". Errors offer "Retry".
- **Keyboard:** every control is a real `button`, `a`, `select`, or `textarea`. Toggle groups use `role="group"` + `aria-pressed`, not `tablist`. Keyboard shortcuts are shown visibly (`⌘↵`) and declared with `aria-keyshortcuts`.
- **Focus:** the global `:focus-visible` ring (2px `--accent`, 2px offset) is never removed. No `outline-none` without an equal replacement.
- **Live regions:** announce state changes with a small `sr-only` `aria-live` span (e.g. "Loaded: {trial}"), never by making a whole transcript live.
- **Motion:** 150ms ease-out color transitions only. `prefers-reduced-motion` disables transitions and every `scrollIntoView` uses `behavior: "auto"` when it is set.
