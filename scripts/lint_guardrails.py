#!/usr/bin/env python3
"""Deterministic architecture & anti-slop guardrails for Gaslight Bench."""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT / "frontend"
FRONTEND_SRC = FRONTEND_DIR / "src"
FRONTEND_INDEX_HTML = FRONTEND_DIR / "index.html"
BACKEND_DIR = ROOT / "backend"

USE_TOKENS = "Use DESIGN.md §3 color tokens (canvas/surface/ink/rule, one cobalt accent, verdict hues)."

BANNED_SLOP_PATTERNS = [
    # First wave: SaaS template styling.
    (r"\bfrom-indigo-\d+", f"Banned indigo gradient (DESIGN.md §2). {USE_TOKENS}"),
    (r"\bfrom-purple-\d+", f"Banned purple gradient (DESIGN.md §2). {USE_TOKENS}"),
    (r"\bto-pink-\d+", f"Banned pink gradient (DESIGN.md §2). {USE_TOKENS}"),
    (r"\bbackdrop-blur\b", "Banned glassmorphism (DESIGN.md §2). Use opaque --surface panels on --canvas."),
    (r"\brounded-(?:xl|2xl|3xl)\b",
     "Banned pillowy rounded corners (DESIGN.md §5). Use rounded-panel/-seg/-ctrl/-chip."),
    (r"\bshadow-(?:md|lg|xl|2xl)\b",
     "Banned floating drop shadows (DESIGN.md §1, §2). Lift panels by value contrast, not shadows."),
    (r"✨", "Banned hollow sparkle emoji (DESIGN.md §2)."),
    # Second wave: "anti-slop" slop.
    (r"(?i)#f5f2eb|#f4f1ea|#c43724",
     f"Banned second-wave cream paper / terracotta palette (DESIGN.md §2). {USE_TOKENS}"),
    (r"Newsreader|Instrument Serif|Playfair",
     "Banned editorial serif face (DESIGN.md §2, §4). Use the display, UI, and mono faces from DESIGN.md §4."),
    (r"\bcursor-blink\b", "Banned fake terminal blinking cursor (DESIGN.md §2)."),
    (r"\bclassName=(?:\"[^\"]*(?<![\w-])label(?![\w-])|\{?`[^`]*(?<![\w-])label(?![\w-]))",
     "Banned uppercase kicker `.label` class (DESIGN.md §2). Use sentence-case text-ink-2 labels."),
    (r"/\*\s*-{3,}", "Banned textbook section-banner comment (DESIGN.md §2 anti-slop)."),
    (r"\b[a-z-]+-\[#", f"Banned hardcoded hex utility (DESIGN.md §2). {USE_TOKENS}"),
    (r"className=(?:\"[^\"]*(?<![\w-])italic(?![\w-])|\{?`[^`]*(?<![\w-])italic(?![\w-]))",
     "Banned italic styling for emphasis or flavor (DESIGN.md §2). Semantic <em> in RichText is fine."),
    (r"--(?:signal-|bg-paper|bg-muted|ink-primary|ink-secondary)",
     f"Deleted legacy CSS token (pre-Calibration Rig). {USE_TOKENS}"),
    (r"\b(?:bg-paper|text-paper|bg-muted|text-tool)\b",
     f"Deleted legacy Tailwind class (pre-Calibration Rig). {USE_TOKENS}"),
]

MONO_TABULAR_MESSAGE = (
    "Banned tabular-nums on a monospace font (DESIGN.md §2, §4): mono digits are already fixed-width. "
    "Drop `num`/`tabular-nums` or use the proportional face."
)
CLASS_STRING = re.compile(r"className=(?:\"([^\"]*)\"|\{?`([^`]*)`)")
MONO_CLASS = re.compile(r"\bfont-mono\b")
TABULAR_CLASS = re.compile(r"(?<![\w-])(?:num|tabular-nums)(?![\w-])")
CSS_RULE = re.compile(r"\{([^{}]*)\}")

TIMER_PATTERNS = [
    (r"\b(?:setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\s*\(",
     "Avoid raw imperative timers in UI views/components. Fix state flow declaratively or isolate in a dedicated hook."),
]


def _line(text: str, offset: int) -> int:
    return text.count("\n", 0, offset) + 1


def frontend_files() -> list[pathlib.Path]:
    files = [p for p in sorted(FRONTEND_SRC.rglob("*")) if p.suffix in {".ts", ".tsx", ".css"}]
    if FRONTEND_INDEX_HTML.exists():
        files.insert(0, FRONTEND_INDEX_HTML)
    return files


def check_mono_tabular(path: pathlib.Path, text: str) -> list[int]:
    """Line numbers where a monospace font is paired with tabular figures."""
    lines: list[int] = []
    if path.suffix == ".tsx":
        for match in CLASS_STRING.finditer(text):
            classes = match.group(1) or match.group(2) or ""
            if MONO_CLASS.search(classes) and TABULAR_CLASS.search(classes):
                lines.append(_line(text, match.start()))
    elif path.suffix == ".css":
        for match in CSS_RULE.finditer(text):
            body = match.group(1)
            if "tabular-nums" in body and re.search(r"--font-mono|monospace", body):
                lines.append(_line(text, match.start()))
    return lines


def check_frontend() -> list[str]:
    errors: list[str] = []
    if not FRONTEND_SRC.exists():
        return ["frontend/src directory not found"]

    for path in frontend_files():
        text = path.read_text(encoding="utf-8")
        rel = path.relative_to(ROOT)

        for pattern, message in BANNED_SLOP_PATTERNS:
            for match in re.finditer(pattern, text):
                errors.append(f"{rel}:{_line(text, match.start())}: {message}")

        for line in check_mono_tabular(path, text):
            errors.append(f"{rel}:{line}: {MONO_TABULAR_MESSAGE}")

        # Enforce API boundary: raw fetch() only allowed inside frontend/src/api.ts
        if path.suffix in {".ts", ".tsx"} and path != FRONTEND_SRC / "api.ts":
            for match in re.finditer(r"\bfetch\s*\(", text):
                errors.append(
                    f"{rel}:{_line(text, match.start())}: Raw fetch() outside frontend/src/api.ts. "
                    "Add a typed helper in src/api.ts instead."
                )

        # Enforce no imperative timers in views/ or components/
        if path.suffix in {".ts", ".tsx"} and any(part in {"views", "components"} for part in path.parts):
            for pattern, message in TIMER_PATTERNS:
                for match in re.finditer(pattern, text):
                    errors.append(f"{rel}:{_line(text, match.start())}: {message}")

    return errors


def check_backend() -> list[str]:
    errors: list[str] = []
    if not BACKEND_DIR.exists():
        return ["backend directory not found"]

    for path in sorted(BACKEND_DIR.glob("*.py")):
        text = path.read_text(encoding="utf-8")
        rel = path.relative_to(ROOT)
        if "from __future__ import annotations" not in text:
            errors.append(
                f"{rel}:1: Missing `from __future__ import annotations` "
                "(required for Python 3.9 compatibility)."
            )
    return errors


def main() -> int:
    errors = check_frontend() + check_backend()
    if errors:
        print("GUARDRAIL VIOLATIONS FOUND:")
        for err in errors:
            print(f"  - {err}")
        return 1
    print("Guardrails passed: 0 violations (first- and second-wave anti-slop, API boundaries, timers, Python 3.9 headers).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
