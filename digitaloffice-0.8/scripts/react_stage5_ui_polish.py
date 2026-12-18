#!/usr/bin/env python3
# DigitalOffice Stage 5: final accessibility and responsive polish.
# Run from digitaloffice-0.8:
#   python3 scripts/react_stage5_ui_polish.py --check
#   python3 scripts/react_stage5_ui_polish.py --apply
# Only edits frontend/src/index.css. No React, API, backend, or business logic changes.

from __future__ import annotations
import argparse
import hashlib
import os
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path.cwd()
TARGET = ROOT / "frontend/src/index.css"
MARKER = "/* DIGITALOFFICE_STAGE5_UI_POLISH_V1 */"

CSS = r'''
/* DIGITALOFFICE_STAGE5_UI_POLISH_V1 */
/* Consistent keyboard focus and disabled-state feedback across the application. */
:where(a, button, input, select, textarea, [role="button"], [tabindex]):focus-visible {
  outline: 3px solid rgb(79 70 229 / 0.72);
  outline-offset: 2px;
}

:where(button, input, select, textarea):disabled {
  cursor: not-allowed;
}

@media screen {
  /* Keep long user-entered values from forcing document previews wider than the viewport. */
  .doc-print-sheet :where(p, td, th, div, span) {
    overflow-wrap: anywhere;
  }

  .doc-print-sheet img {
    max-width: 100%;
    height: auto;
  }
}

/* Do not print interactive focus rings or browser link decoration. */
@media print {
  :where(a, button, input, select, textarea, [role="button"], [tabindex]):focus-visible {
    outline: 0 !important;
  }

  .print-area a {
    color: inherit !important;
    text-decoration: none !important;
  }
}
'''

def digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()

def atomic_write(path: Path, value: str) -> None:
    fd, tmp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as handle:
            handle.write(value)
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise

def main() -> int:
    parser = argparse.ArgumentParser(description="Stage 5 final UI polish")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--check", action="store_true")
    group.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    if not TARGET.is_file():
        print(f"ERROR: {TARGET} not found. Run from digitaloffice-0.8.")
        return 2

    original = TARGET.read_text(encoding="utf-8")
    if MARKER in original:
        print("Stage 5 is already applied; no changes made.")
        print(f"SHA256: {digest(original)}")
        return 0

    updated = original.rstrip() + "\n\n" + CSS.lstrip()
    print("Stage 5 preflight")
    print(f"Target: {TARGET.relative_to(ROOT)}")
    print(f"SHA256 before: {digest(original)}")
    print(f"SHA256 after : {digest(updated)}")

    if args.check:
        print("CHECK ONLY: patch is ready; no files changed.")
        return 0

    backup = TARGET.with_name(
        TARGET.name + ".stage5-" + datetime.now().strftime("%Y%m%d-%H%M%S") + ".bak"
    )
    backup.write_text(original, encoding="utf-8")
    atomic_write(TARGET, updated)
    print("APPLIED.")
    print(f"Backup: {backup.relative_to(ROOT)}")
    print("Next: npm run build, git diff --check, then run the Stage 5 UI regression checklist.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

