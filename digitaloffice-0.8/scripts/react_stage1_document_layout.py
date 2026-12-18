#!/usr/bin/env python3
"""Stage 1: shared invoice/quotation/purchase document preview layout patch.

Run from digitaloffice-0.8:
  python3 scripts/react_stage1_document_layout.py --check
  python3 scripts/react_stage1_document_layout.py --apply
  cd frontend && npm run build

Only changes TaxDocumentPrint.tsx and index.css. Screen-only styling;
no invoice calculations, API behavior, document data, or print rules changed.
"""
from __future__ import annotations
import argparse
import datetime as dt
import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    "print": ROOT / "frontend/src/components/TaxDocumentPrint.tsx",
    "css": ROOT / "frontend/src/index.css",
}
MARKER = "/* DIGITALOFFICE_STAGE1_DOCUMENT_PREVIEW_V1 */"

ANCHORS = [
    (
        'className={`${preview ? \'\' : \'print-area \'} ${s.printFormat === \'THERMAL\' ? \'thermal-print-area\' : \'a4-print-area\'} relative mx-auto bg-white p-[12mm] text-slate-800 shadow-sm ring-1 ring-slate-200 print:shadow-none print:ring-0`}',
        'className={`doc-print-sheet ${preview ? \'\' : \'print-area \'} ${s.printFormat === \'THERMAL\' ? \'thermal-print-area\' : \'a4-print-area\'} relative mx-auto bg-white p-[12mm] text-slate-800 shadow-sm ring-1 ring-slate-200 print:shadow-none print:ring-0`}',
    ),
    (
        '<section className="grid grid-cols-2 border-y border-slate-300">',
        '<section className="doc-print-meta grid grid-cols-2 border-y border-slate-300">',
    ),
    (
        '<table className="mt-4 w-full border-collapse">',
        '<table className="doc-print-items mt-4 w-full border-collapse">',
    ),
    (
        '<section className="mt-4 grid grid-cols-[1fr_auto] gap-8">',
        '<section className="doc-print-totals mt-4 grid grid-cols-[1fr_auto] gap-8">',
    ),
    (
        '<footer className="mt-6 grid grid-cols-2 gap-8 border-t border-slate-300 pt-4">',
        '<footer className="doc-print-footer mt-6 grid grid-cols-2 gap-8 border-t border-slate-300 pt-4">',
    ),
]

CSS_BLOCK = """

/* DIGITALOFFICE_STAGE1_DOCUMENT_PREVIEW_V1 */
/* Shared on-screen preview for invoices, credit notes, quotations and purchase bills. */
@media screen {
  .doc-print-sheet {
    box-sizing: border-box;
    width: min(210mm, calc(100vw - 24px));
    max-width: 100%;
    overflow-wrap: anywhere;
  }

  .doc-print-sheet table { max-width: 100%; }
  .doc-print-sheet .doc-print-meta > div,
  .doc-print-sheet .doc-print-totals > div,
  .doc-print-sheet .doc-print-footer > div { min-width: 0; }

  @media (max-width: 640px) {
    .doc-print-sheet {
      width: calc(100vw - 20px);
      padding: 16px !important;
      font-size: 10px !important;
    }
    .doc-print-sheet header { flex-wrap: wrap; gap: 12px; }
    .doc-print-sheet header > div { min-width: 0; max-width: 100%; }
    .doc-print-sheet .doc-print-meta { grid-template-columns: minmax(0, 1fr); }
    .doc-print-sheet .doc-print-meta > div:first-child {
      border-right: 0;
      border-bottom: 1px solid #cbd5e1;
    }
    .doc-print-sheet .doc-print-meta > div { padding: 10px; }
    .doc-print-sheet .doc-print-items { font-size: 9px; table-layout: auto; }
    .doc-print-sheet .doc-print-items th,
    .doc-print-sheet .doc-print-items td {
      padding: 4px 3px;
      overflow-wrap: anywhere;
    }
    .doc-print-sheet .doc-print-totals {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }
    .doc-print-sheet .doc-print-totals > table { width: 100%; max-width: 100%; }
    .doc-print-sheet .doc-print-footer {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
    .doc-print-sheet .doc-print-footer > div:last-child {
      align-items: flex-start;
      text-align: left;
    }
  }

  @media (min-width: 641px) and (max-width: 900px) {
    .doc-print-sheet { padding: 24px !important; }
    .doc-print-sheet .doc-print-items { font-size: 10px; }
    .doc-print-sheet .doc-print-items th,
    .doc-print-sheet .doc-print-items td {
      padding-left: 4px;
      padding-right: 4px;
    }
  }
}
"""

def digest(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()

def main():
    ap = argparse.ArgumentParser()
    group = ap.add_mutually_exclusive_group(required=True)
    group.add_argument("--check", action="store_true")
    group.add_argument("--apply", action="store_true")
    args = ap.parse_args()

    for path in FILES.values():
        if not path.is_file():
            print(f"ERROR: missing expected file: {path}", file=sys.stderr)
            return 2

    before = {k: p.read_text(encoding="utf-8") for k, p in FILES.items()}
    after = dict(before)

    source = after["print"]
    for old, new in ANCHORS:
        if new in source:
            continue
        count = source.count(old)
        if count != 1:
            print(f"ERROR: safe patch stopped; expected one anchor, found {count}: {old}", file=sys.stderr)
            return 2
        source = source.replace(old, new, 1)
    after["print"] = source

    css = after["css"]
    if MARKER not in css:
        after["css"] = css.rstrip() + "\n" + CSS_BLOCK

    changed = [k for k in FILES if before[k] != after[k]]
    if not changed:
        print("Stage 1 is already applied. No files changed.")
        return 0

    print("Planned changes:")
    for key in changed:
        print(f"- {FILES[key].relative_to(ROOT)}")
        print(f"  before sha256: {digest(before[key])}")
        print(f"  after  sha256: {digest(after[key])}")

    if args.check:
        print("CHECK PASS. No files modified. Use --apply to apply.")
        return 0

    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    backups = []
    try:
        # Back up all targets before modifying either file.
        for key in changed:
            backup = FILES[key].with_name(FILES[key].name + f".stage1-backup-{stamp}")
            if backup.exists():
                raise RuntimeError(f"Refusing to overwrite existing backup: {backup}")
            backup.write_text(before[key], encoding="utf-8")
            backups.append(backup)
        for key in changed:
            path = FILES[key]
            temp = path.with_name(path.name + ".stage1.tmp")
            if temp.exists():
                raise RuntimeError(f"Refusing to overwrite temporary file: {temp}")
            temp.write_text(after[key], encoding="utf-8")
            temp.replace(path)
    except Exception as exc:
        print(f"ERROR applying patch: {exc}", file=sys.stderr)
        print("Backups created:")
        for b in backups:
            print(f"- {b}")
        return 3

    print("Stage 1 applied successfully.")
    print("Backups:")
    for b in backups:
        print(f"- {b.relative_to(ROOT)}")
    print("\nValidation commands:")
    print("  cd frontend && npm run build")
    print("  git diff --check")
    print("  git diff -- frontend/src/components/TaxDocumentPrint.tsx frontend/src/index.css")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

