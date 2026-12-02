#!/usr/bin/env python3
"""Deterministic architecture & anti-slop guardrails for Gaslight Bench."""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FRONTEND_SRC = ROOT / "frontend" / "src"
BACKEND_DIR = ROOT / "backend"

BANNED_SLOP_PATTERNS = [
    (r"\bfrom-indigo-\d+", "Banned indigo gradient (DESIGN.md §2). Use solid high-contrast editorial ink/signal colors."),
    (r"\bfrom-purple-\d+", "Banned purple gradient (DESIGN.md §2). Use solid high-contrast editorial ink/signal colors."),
    (r"\bto-pink-\d+", "Banned pink gradient (DESIGN.md §2). Use solid high-contrast editorial ink/signal colors."),
    (r"\bbackdrop-blur\b", "Banned glassmorphism (DESIGN.md §2). Use opaque warm paper/surface tokens with 1px hairlines."),
    (r"\brounded-(?:xl|2xl|3xl)\b", "Banned pillowy rounded corners (DESIGN.md §5). Max radius is 2px."),
    (r"\bshadow-(?:md|lg|xl|2xl)\b", "Banned floating drop shadows (DESIGN.md §5). Use 1px hairline borders instead."),
    (r"✨", "Banned hollow sparkle emoji (DESIGN.md §2)."),
]

TIMER_PATTERNS = [
    (r"\b(?:setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\s*\(",
     "Avoid raw imperative timers in UI views/components. Fix state flow declaratively or isolate in a dedicated hook."),
]


def check_frontend() -> list[str]:
    errors: list[str] = []
    if not FRONTEND_SRC.exists():
        return ["frontend/src directory not found"]

    for path in sorted(FRONTEND_SRC.rglob("*")):
        if path.suffix not in {".ts", ".tsx", ".css"}:
            continue
        text = path.read_text(encoding="utf-8")
        rel = path.relative_to(ROOT)

        for pattern, message in BANNED_SLOP_PATTERNS:
            for match in re.finditer(pattern, text):
                line = text.count("\n", 0, match.start()) + 1
                errors.append(f"{rel}:{line}: {message}")

        # Enforce API boundary: raw fetch() only allowed inside frontend/src/api.ts
        if path.suffix in {".ts", ".tsx"} and path != FRONTEND_SRC / "api.ts":
            for match in re.finditer(r"\bfetch\s*\(", text):
                line = text.count("\n", 0, match.start()) + 1
                errors.append(
                    f"{rel}:{line}: Raw fetch() outside frontend/src/api.ts. "
                    "Add a typed helper in src/api.ts instead."
                )

        # Enforce no imperative timers in views/ or components/
        if path.suffix in {".ts", ".tsx"} and any(part in {"views", "components"} for part in path.parts):
            for pattern, message in TIMER_PATTERNS:
                for match in re.finditer(pattern, text):
                    line = text.count("\n", 0, match.start()) + 1
                    errors.append(f"{rel}:{line}: {message}")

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
    print("Guardrails passed: 0 violations (anti-slop, API boundaries, timers, Python 3.9 headers).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
