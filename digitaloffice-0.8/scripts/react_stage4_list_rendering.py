#!/usr/bin/env python3
"""DigitalOffice Stage 4: reduce repeated list filtering and prevent stale role updates.

Run from digitaloffice-0.8:
  python3 scripts/react_stage4_list_rendering.py --check
  python3 scripts/react_stage4_list_rendering.py --apply

Targets:
  frontend/src/pages/app/Invoices.tsx
  frontend/src/pages/app/Customers.tsx
  frontend/src/lib/business.tsx
"""
from __future__ import annotations
import argparse, hashlib, os, tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path.cwd()
FILES = {
    "invoices": ROOT / "frontend/src/pages/app/Invoices.tsx",
    "customers": ROOT / "frontend/src/pages/app/Customers.tsx",
    "business": ROOT / "frontend/src/lib/business.tsx",
}
MARKER = "// DIGITALOFFICE_STAGE4_LIST_RENDERING_V1"

REPLACEMENTS = {
"invoices": [
("import { useEffect, useState } from 'react';",
 "import { useEffect, useMemo, useState } from 'react';"),
("""  const filtered = (list ?? []).filter((i) => `${i.invoiceNumber} ${i.customerName}`.toLowerCase().includes(q.toLowerCase()));""",
 """  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return list ?? [];
    return (list ?? []).filter((i) => `${i.invoiceNumber} ${i.customerName}`.toLowerCase().includes(query));
  }, [list, q]);""")
],
"customers": [
("import { useEffect, useState, type FormEvent } from 'react';",
 "import { useEffect, useMemo, useState, type FormEvent } from 'react';"),
("""  const filtered = list.filter((c) => `${c.name} ${c.gstin ?? ''} ${c.phone ?? ''}`.toLowerCase().includes(q.toLowerCase()));""",
 """  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return list;
    return list.filter((c) => `${c.name} ${c.gstin ?? ''} ${c.phone ?? ''}`.toLowerCase().includes(query));
  }, [list, q]);""")
],
"business": [
("""  useEffect(() => {
    setMe(null);
    if (!business) return;
    api<MeResponse>(`/businesses/${business.id}/members/me`)
      .then(setMe)
      .catch(() => setMe({ role: 'STAFF', canViewFinancials: false, staffCanViewFinancials: false }));
  }, [business?.id, roleTick]); // eslint-disable-line react-hooks/exhaustive-deps""",
 """  useEffect(() => {
    let active = true;
    setMe(null);
    if (!business) return () => { active = false; };
    api<MeResponse>(`/businesses/${business.id}/members/me`)
      .then((result) => { if (active) setMe(result); })
      .catch(() => {
        if (active) setMe({ role: 'STAFF', canViewFinancials: false, staffCanViewFinancials: false });
      });
    return () => { active = false; };
  }, [business?.id, roleTick]); // eslint-disable-line react-hooks/exhaustive-deps""")
]
}

def sha(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()

def atomic_write(path: Path, data: str) -> None:
    fd, tmp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
            f.write(data)
        os.replace(tmp, path)
    except Exception:
        try: os.unlink(tmp)
        except OSError: pass
        raise

def main() -> int:
    ap = argparse.ArgumentParser(description="Stage 4 list rendering and stale request safety")
    group = ap.add_mutually_exclusive_group(required=True)
    group.add_argument("--check", action="store_true")
    group.add_argument("--apply", action="store_true")
    args = ap.parse_args()

    missing = [str(p.relative_to(ROOT)) for p in FILES.values() if not p.is_file()]
    if missing:
        print("ERROR: Missing files; run from digitaloffice-0.8:", ", ".join(missing))
        return 2

    originals = {key: path.read_text(encoding="utf-8") for key, path in FILES.items()}
    updated = {}
    changed = {}
    for key, src in originals.items():
        if MARKER in src:
            updated[key], changed[key] = src, False
            continue
        out = src
        for old, new in REPLACEMENTS[key]:
            count = out.count(old)
            if count != 1:
                print(f"ERROR: {key} anchor expected exactly once, found {count}: {old[:110]!r}")
                print("No files changed. Share the current source snippet to tailor the patch.")
                return 3
            out = out.replace(old, new, 1)
        # Per-file marker, inserted at file start so repeat runs are safe.
        updated[key] = MARKER + "\n" + out
        changed[key] = True

    print("Stage 4 preflight")
    for key, path in FILES.items():
        print(f"- {path.relative_to(ROOT)}: {'CHANGE REQUIRED' if changed[key] else 'ALREADY APPLIED'}")
        print(f"  SHA256 before: {sha(originals[key])}")
        print(f"  SHA256 after : {sha(updated[key])}")

    if args.check:
        print("CHECK ONLY: no files changed.")
        return 0

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backups = []
    for key, path in FILES.items():
        if changed[key]:
            backup = path.with_name(path.name + f".stage4-{stamp}.bak")
            backup.write_text(originals[key], encoding="utf-8")
            backups.append(backup)
    try:
        for key, path in FILES.items():
            if changed[key]:
                atomic_write(path, updated[key])
    except Exception:
        print("Write failed; restore from these backups:")
        for backup in backups: print(f"- {backup}")
        raise

    print("APPLIED. Backups:")
    for backup in backups: print(f"- {backup.relative_to(ROOT)}")
    print("Run npm run build and test invoice/customer search plus business switching.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

