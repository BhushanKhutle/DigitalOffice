#!/usr/bin/env python3
"""
Guarded POS split-payment exact-total patch.
Changes only frontend/src/pages/app/POS.tsx.
Creates a timestamped backup. Does not build, deploy, restart, commit, or push.
"""
from pathlib import Path
from datetime import datetime
import shutil
import sys

ROOT = Path.cwd()
TARGET = ROOT / "frontend/src/pages/app/POS.tsx"

if not TARGET.is_file():
    print(f"PATCH ABORTED: {TARGET} not found. Run from the digitaloffice-0.8 project root.")
    sys.exit(1)

original = TARGET.read_text(encoding="utf-8")
updated = original

old_checkout = "cash + digital + 0.001 < totals.grand"
new_checkout = "Math.abs(cash + digital - totals.grand) > 0.01"

old_button = "(Number(splitCash || 0) + Number(splitDigital || 0) < totals.grand || (Number(splitDigital || 0) > 0 && !digitalConfirmed))"
new_button = "(Math.abs(Number(splitCash || 0) + Number(splitDigital || 0) - totals.grand) > 0.01 || (Number(splitDigital || 0) > 0 && !digitalConfirmed))"

checks = [
    ("checkout split-total validation", old_checkout, new_checkout),
    ("split checkout button validation", old_button, new_button),
]

for label, old, new in checks:
    count = updated.count(old)
    if count != 1:
        print(f"PATCH ABORTED: {label}: expected one anchor, found {count}; no changes made.")
        sys.exit(1)
    updated = updated.replace(old, new, 1)

# Verify no stale underpayment-only comparison remains in these guarded expressions.
if old_checkout in updated or old_button in updated:
    print("PATCH ABORTED: stale validation anchor remains; no changes made.")
    sys.exit(1)

backup_dir = ROOT / "backups"
backup_dir.mkdir(exist_ok=True)
stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
backup = backup_dir / f"pre-pos-split-exact-total-{stamp}.tsx"
shutil.copy2(TARGET, backup)

TARGET.write_text(updated, encoding="utf-8")

print("POS SPLIT-PAYMENT PATCH INSTALLED")
print(f"Changed: {TARGET.relative_to(ROOT)}")
print(f"Backup:  {backup.relative_to(ROOT)}")
print("Split Cash + UPI/Card must now equal the invoice total (tolerance ₹0.01).")
print("No database migration, build, deploy, restart, commit, or push was performed.")

