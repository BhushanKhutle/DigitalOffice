#!/usr/bin/env python3
"""
DigitalOffice: fix spreadsheet new-sheet status handling.

Run from the digitaloffice-0.8 project root:
  python3 scripts/react_sheet_new_status_fix.py --check
  python3 scripts/react_sheet_new_status_fix.py --apply

Only edits:
  frontend/src/editors/sheet/SheetEditor.tsx
Creates a timestamped backup before applying.
"""
from __future__ import annotations

import argparse
import hashlib
import os
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path.cwd()
TARGET = ROOT / "frontend/src/editors/sheet/SheetEditor.tsx"

OLD = """    await mount();
    setStatus('');
  };

  const openFromComputer = async () => {"""

NEW = """    const mounted = await mount();
    if (mounted) setStatus('');
  };

  const openFromComputer = async () => {"""

def sha256(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()

def atomic_write(path: Path, content: str) -> None:
    fd, tmp_name = tempfile.mkstemp(
        prefix=path.name + ".", suffix=".tmp", dir=str(path.parent)
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as handle:
            handle.write(content)
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise

def main() -> int:
    parser = argparse.ArgumentParser(description="Fix SheetEditor new-sheet status handling")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="Check patch applicability only")
    mode.add_argument("--apply", action="store_true", help="Apply the patch")
    args = parser.parse_args()

    if not TARGET.is_file():
        print("ERROR: Run this script from the digitaloffice-0.8 project root.")
        return 2

    original = TARGET.read_text(encoding="utf-8")

    if NEW in original:
        print("Already fixed. No changes made.")
        return 0

    if original.count(OLD) != 1:
        print("ERROR: Expected exact newSheet() code was not found exactly once.")
        print("No changes made. Inspect SheetEditor.tsx before proceeding.")
        return 3

    updated = original.replace(OLD, NEW, 1)

    print("Spreadsheet new-sheet status fix")
    print(f"Target: {TARGET.relative_to(ROOT)}")
    print(f"SHA256 before: {sha256(original)}")
    print(f"SHA256 after : {sha256(updated)}")

    if args.check:
        print("CHECK ONLY: patch is ready; no files changed.")
        return 0

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup = TARGET.with_name(TARGET.name + f".status-fix-{stamp}.bak")
    backup.write_text(original, encoding="utf-8")

    try:
        atomic_write(TARGET, updated)
    except Exception:
        print(f"Write failed. Original backup: {backup}")
        raise

    print("APPLIED.")
    print(f"Backup: {backup.relative_to(ROOT)}")
    print("Next steps:")
    print("  npm run build")
    print("  git diff --check")
    print("  git diff -- frontend/src/editors/sheet/SheetEditor.tsx")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

