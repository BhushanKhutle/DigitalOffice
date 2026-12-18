#!/usr/bin/env python3
from __future__ import annotations
import argparse, hashlib, os, tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path.cwd()
COMPONENT = ROOT / "frontend/src/components/TaxDocumentPrint.tsx"
CSS = ROOT / "frontend/src/index.css"
MARKER = "/* DIGITALOFFICE_STAGE2_PRINT_PDF_V1 */"

OLD_CLASS = """<article className={`doc-print-sheet ${preview ? '' : 'print-area '} ${s.printFormat === 'THERMAL' ? 'thermal-print-area' : 'a4-print-area'} relative mx-auto bg-white p-[12mm] text-slate-800 shadow-sm ring-1 ring-slate-200 print:shadow-none print:ring-0`} style={pageStyle}>"""
NEW_CLASS = """<article className={`doc-print-sheet ${preview ? '' : 'print-area '} ${s.printFormat === 'THERMAL' ? 'thermal-print-area' : s.paperSize === 'Letter' ? 'letter-print-area' : 'a4-print-area'} relative mx-auto bg-white p-[12mm] text-slate-800 shadow-sm ring-1 ring-slate-200 print:shadow-none print:ring-0`} style={pageStyle}>"""

CSS_BLOCK = r"""
/* DIGITALOFFICE_STAGE2_PRINT_PDF_V1 */
/* Reliable browser print / Save as PDF for shared tax documents.
   Thermal printing remains governed by TaxDocumentPrint's existing rules. */
@media print {
  .a4-print-area,
  .letter-print-area {
    box-sizing: border-box !important;
    margin: 0 !important;
    box-shadow: none !important;
    overflow: visible !important;
  }

  .a4-print-area {
    width: 210mm !important;
    max-width: 210mm !important;
    padding: 12mm !important;
  }

  .letter-print-area {
    width: 216mm !important;
    max-width: 216mm !important;
    padding: 12mm !important;
  }

  .a4-print-area table,
  .letter-print-area table {
    width: 100%;
    max-width: 100%;
    border-collapse: collapse;
  }

  .a4-print-area thead,
  .letter-print-area thead { display: table-header-group; }

  .a4-print-area tfoot,
  .letter-print-area tfoot { display: table-footer-group; }

  .a4-print-area tr,
  .letter-print-area tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .a4-print-area th,
  .a4-print-area td,
  .letter-print-area th,
  .letter-print-area td {
    overflow-wrap: anywhere;
    word-break: normal;
  }

  .a4-print-area .doc-print-meta,
  .a4-print-area .doc-print-totals,
  .a4-print-area .doc-print-footer,
  .letter-print-area .doc-print-meta,
  .letter-print-area .doc-print-totals,
  .letter-print-area .doc-print-footer {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .a4-print-area img,
  .letter-print-area img {
    max-width: 100% !important;
    height: auto;
  }

  .a4-print-area p,
  .letter-print-area p {
    orphans: 2;
    widows: 2;
    overflow-wrap: anywhere;
  }
}
"""

def sha(data: str) -> str:
    return hashlib.sha256(data.encode("utf-8")).hexdigest()

def atomic_write(path: Path, data: str) -> None:
    fd, tmp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
            f.write(data)
        os.replace(tmp_name, path)
    except Exception:
        try: os.unlink(tmp_name)
        except OSError: pass
        raise

def transform_component(src: str):
    if NEW_CLASS in src: return src, False
    count = src.count(OLD_CLASS)
    if count != 1:
        raise RuntimeError(f"TaxDocumentPrint article anchor expected once; found {count}. No files changed.")
    return src.replace(OLD_CLASS, NEW_CLASS, 1), True

def transform_css(src: str):
    if MARKER in src: return src, False
    if "DIGITALOFFICE_STAGE1_DOCUMENT_PREVIEW_V1" not in src:
        raise RuntimeError("Stage 1 marker missing from index.css. No files changed.")
    return src.rstrip() + "\n\n" + CSS_BLOCK.lstrip(), True

def main():
    parser = argparse.ArgumentParser(description="DigitalOffice Stage 2 print/PDF patch")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--check", action="store_true")
    group.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    if not COMPONENT.is_file() or not CSS.is_file():
        print("ERROR: Run from the digitaloffice-0.8 project root.")
        return 2

    originals = {p: p.read_text(encoding="utf-8") for p in (COMPONENT, CSS)}
    try:
        results = {
            COMPONENT: transform_component(originals[COMPONENT]),
            CSS: transform_css(originals[CSS]),
        }
    except RuntimeError as exc:
        print(f"ERROR: {exc}")
        return 3

    print("Stage 2 preflight")
    for p in (COMPONENT, CSS):
        new, changed = results[p]
        print(f"- {p.relative_to(ROOT)}: {'CHANGE REQUIRED' if changed else 'ALREADY APPLIED'}")
        print(f"  SHA256 before: {sha(originals[p])}")
        print(f"  SHA256 after : {sha(new)}")

    if args.check:
        print("CHECK ONLY: no files changed.")
        return 0

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backups = []
    for p in (COMPONENT, CSS):
        if results[p][1]:
            backup = p.with_name(p.name + f".stage2-{stamp}.bak")
            backup.write_text(originals[p], encoding="utf-8")
            backups.append(backup)

    try:
        for p in (COMPONENT, CSS):
            new, changed = results[p]
            if changed: atomic_write(p, new)
    except Exception:
        print("Write failed. Timestamped backups:")
        for b in backups: print(f"- {b}")
        raise

    print("APPLIED. Backups:")
    for b in backups: print(f"- {b.relative_to(ROOT)}")
    print("Next: npm run build, then test A4, Letter (if enabled), and 80mm Thermal in Print Preview.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

