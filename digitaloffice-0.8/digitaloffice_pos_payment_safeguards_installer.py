#!/usr/bin/env python3
"""
Safe one-shot POS payment validation patch.

Changes only frontend/src/pages/app/POS.tsx:
- Rejects negative, non-finite, or insufficient split tender amounts.
- Invalidates manual UPI/Card confirmation whenever cart/payment inputs change.
- Creates a timestamped backup before writing.
- Does not build, deploy, restart, migrate, commit, or push.
"""

from pathlib import Path
from datetime import datetime
import re
import shutil
import sys

ROOT = Path.cwd()
POS = ROOT / "frontend/src/pages/app/POS.tsx"
BACKUP_ROOT = ROOT / "backups"

def abort(message):
    print(f"PATCH ABORTED: {message}")
    print("No source file was changed.")
    sys.exit(1)

if not POS.is_file():
    abort(
        "frontend/src/pages/app/POS.tsx not found. "
        "Run this script from the digitaloffice-0.8 project root."
    )

source = POS.read_text(encoding="utf-8")
updated = source

# Idempotency guard.
if "POS_SPLIT_AMOUNT_VALIDATION_V1" in source and "POS_CONFIRMATION_INVALIDATION_V1" in source:
    print("PATCH ALREADY INSTALLED: both safeguards are present.")
    sys.exit(0)

# Confirm the expected payment state and total calculation exist.
required = [
    "const [splitCash, setSplitCash] = useState('');",
    "const [splitDigital, setSplitDigital] = useState('');",
    "const [splitDigitalMode, setSplitDigitalMode] = useState<'UPI' | 'CARD'>('UPI');",
    "const [digitalConfirmed, setDigitalConfirmed] = useState(false);",
    "const totals = calcTotals(lineCalcs);",
    "const checkout = async () => {",
]
for anchor in required:
    if updated.count(anchor) != 1:
        abort(f"Expected exactly one source anchor, got {updated.count(anchor)}: {anchor}")

# Ensure useEffect is imported before adding the dependency-based invalidation.
if not re.search(r"\buseEffect\b", updated.splitlines()[0:20].__str__()):
    # More reliable check across the import section.
    import_section = "\n".join(updated.splitlines()[:30])
    if not re.search(r"\buseEffect\b", import_section):
        abort("useEffect is not imported in the first 30 lines; refusing to modify imports automatically.")

# Invalidate the cashier confirmation whenever cart or payment inputs change.
effect_anchor = "  const totals = calcTotals(lineCalcs);\n"
effect_patch = (
    effect_anchor
    + "\n"
    + "  // POS_CONFIRMATION_INVALIDATION_V1: confirmation is valid only for unchanged bill/payment inputs.\n"
    + "  useEffect(() => {\n"
    + "    setDigitalConfirmed(false);\n"
    + "  }, [cart, totals.grand, splitCash, splitDigital, splitDigitalMode, paymentMode]);\n"
)
updated = updated.replace(effect_anchor, effect_patch, 1)

# Validate split tender values before any checkout request is made.
checkout_anchor = "  const checkout = async () => {\n"
validation = (
    checkout_anchor
    + "    // POS_SPLIT_AMOUNT_VALIDATION_V1: reject invalid split tenders before checkout.\n"
    + "    if (paymentMode === 'SPLIT') {\n"
    + "      const cash = Number(splitCash || 0);\n"
    + "      const digital = Number(splitDigital || 0);\n"
    + "      if (\n"
    + "        !Number.isFinite(cash) ||\n"
    + "        !Number.isFinite(digital) ||\n"
    + "        cash < 0 ||\n"
    + "        digital < 0 ||\n"
    + "        cash + digital + 0.001 < totals.grand\n"
    + "      ) {\n"
    + "        setError('Enter valid non-negative split amounts that cover the bill total.');\n"
    + "        return;\n"
    + "      }\n"
    + "    }\n"
)
updated = updated.replace(checkout_anchor, validation, 1)

if updated == source:
    abort("No changes were produced.")

# Final sanity checks.
if updated.count("POS_SPLIT_AMOUNT_VALIDATION_V1") != 1:
    abort("Split validation marker check failed.")
if updated.count("POS_CONFIRMATION_INVALIDATION_V1") != 1:
    abort("Confirmation invalidation marker check failed.")
if "setDigitalConfirmed(false);" not in updated:
    abort("Confirmation reset check failed.")

timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
backup_dir = BACKUP_ROOT / f"pre-pos-payment-safeguards-{timestamp}"
backup_dir.mkdir(parents=True, exist_ok=False)
shutil.copy2(POS, backup_dir / "POS.tsx")

try:
    POS.write_text(updated, encoding="utf-8")
except Exception:
    shutil.copy2(backup_dir / "POS.tsx", POS)
    abort("Write failed; original POS.tsx was restored from backup.")

print("POS PAYMENT SAFEGUARDS INSTALLED")
print(f"Changed: {POS.relative_to(ROOT)}")
print(f"Backup:  {backup_dir}")
print("Added: split tender validation (finite, non-negative, total coverage).")
print("Added: invalidate UPI/Card confirmation when cart/payment inputs change.")
print("No database migration, build, deploy, restart, commit, or push was performed.")

