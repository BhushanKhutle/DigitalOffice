#!/usr/bin/env python3
"""DigitalOffice Stage 3: defer spreadsheet engine and XLSX conversion loading.

Run from digitaloffice-0.8:
  python3 scripts/react_stage3_sheet_lazy_loading.py --check
  python3 scripts/react_stage3_sheet_lazy_loading.py --apply

Only edits frontend/src/editors/sheet/SheetEditor.tsx.
"""
from __future__ import annotations
import argparse, hashlib, os, tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path.cwd()
TARGET = ROOT / "frontend/src/editors/sheet/SheetEditor.tsx"
MARKER = "// DIGITALOFFICE_STAGE3_SHEET_LAZY_LOADING_V1"

REPLACEMENTS = [
(
"""import { createUniver, defaultTheme, LocaleType, merge } from '@univerjs/presets';
import { UniverSheetsCorePreset } from '@univerjs/presets/preset-sheets-core';
import sheetsCoreEnUS from '@univerjs/presets/preset-sheets-core/locales/en-US';
""",
""""""
),
(
"""import { csvToWorkbook, sheetToCsv, workbookToXlsx, xlsxToWorkbook, type WorkbookSnapshot } from './xlsxConvert';""",
"""import type { WorkbookSnapshot } from './xlsxConvert';"""
),
(
"""  const instRef = useRef<UniverInstance | null>(null);""",
"""  const instRef = useRef<UniverInstance | null>(null);
  const mountSequenceRef = useRef(0);"""
),
(
"""  const mount = useCallback((data?: Partial<WorkbookSnapshot>) => {
    const host = hostRef.current;
    if (!host) return;
    instRef.current?.univer.dispose();
    host.innerHTML = '';
    const el = document.createElement('div');
    el.style.height = '100%';
    host.appendChild(el);

    const { univer, univerAPI } = createUniver({
      locale: LocaleType.EN_US,
      locales: { [LocaleType.EN_US]: merge({}, sheetsCoreEnUS) },
      theme: defaultTheme,
      presets: [UniverSheetsCorePreset({ container: el })],
    });
    const api = univerAPI as unknown as UniverInstance['api'];
    api.createUniverSheet(data ?? { name: 'Workbook' });
    instRef.current = { univer, api };
  }, []);""",
"""  const mount = useCallback(async (data?: Partial<WorkbookSnapshot>) => {
    const host = hostRef.current;
    if (!host) return;
    const sequence = ++mountSequenceRef.current;
    instRef.current?.univer.dispose();
    instRef.current = null;
    host.innerHTML = '';

    // Keep the large spreadsheet engine out of the initial editor chunk.
    const [{ createUniver, defaultTheme, LocaleType, merge },
      { UniverSheetsCorePreset }, { default: sheetsCoreEnUS }] = await Promise.all([
      import('@univerjs/presets'),
      import('@univerjs/presets/preset-sheets-core'),
      import('@univerjs/presets/preset-sheets-core/locales/en-US'),
    ]);

    // Ignore stale async mounts (e.g. rapid file changes or route navigation).
    if (sequence !== mountSequenceRef.current || hostRef.current !== host) return;

    const el = document.createElement('div');
    el.style.height = '100%';
    host.appendChild(el);
    const { univer, univerAPI } = createUniver({
      locale: LocaleType.EN_US,
      locales: { [LocaleType.EN_US]: merge({}, sheetsCoreEnUS) },
      theme: defaultTheme,
      presets: [UniverSheetsCorePreset({ container: el })],
    });
    const api = univerAPI as unknown as UniverInstance['api'];
    api.createUniverSheet(data ?? { name: 'Workbook' });
    instRef.current = { univer, api };
  }, []);"""
),
(
"""  useEffect(() => () => {
    instRef.current?.univer.dispose();
    instRef.current = null;
  }, []);""",
"""  useEffect(() => () => {
    mountSequenceRef.current += 1;
    instRef.current?.univer.dispose();
    instRef.current = null;
  }, []);"""
),
(
"""      const data = f.name.toLowerCase().endsWith('.csv')
        ? csvToWorkbook(await f.text(), name, LocaleType.EN_US)
        : xlsxToWorkbook(await f.arrayBuffer(), name, LocaleType.EN_US);""",
"""      const convert = await import('./xlsxConvert');
      const data = f.name.toLowerCase().endsWith('.csv')
        ? convert.csvToWorkbook(await f.text(), name, 'en-US')
        : convert.xlsxToWorkbook(await f.arrayBuffer(), name, 'en-US');"""
),
(
"""  const exportXlsx = () => {
    const snap = snapshot();
    if (!snap) return;
    downloadBlob(workbookToXlsx(snap), `${fileName || 'spreadsheet'}.xlsx`, XLSX_MIME);
  };

  const exportCsv = () => {
    const wb = instRef.current?.api.getActiveWorkbook();
    const snap = snapshot();
    if (!snap || !wb) return;
    const activeId = wb.getActiveSheet?.()?.getSheetId() ?? snap.sheetOrder[0];
    const sheet = snap.sheets[activeId];
    if (!sheet) return;
    downloadBlob(new Blob([BOM + sheetToCsv(sheet)], { type: 'text/csv;charset=utf-8' }), `${fileName || 'sheet'}-${sheet.name}.csv`);
  };""",
"""  const exportXlsx = async () => {
    const snap = snapshot();
    if (!snap) return;
    const { workbookToXlsx } = await import('./xlsxConvert');
    downloadBlob(workbookToXlsx(snap), `${fileName || 'spreadsheet'}.xlsx`, XLSX_MIME);
  };

  const exportCsv = async () => {
    const wb = instRef.current?.api.getActiveWorkbook();
    const snap = snapshot();
    if (!snap || !wb) return;
    const activeId = wb.getActiveSheet?.()?.getSheetId() ?? snap.sheetOrder[0];
    const sheet = snap.sheets[activeId];
    if (!sheet) return;
    const { sheetToCsv } = await import('./xlsxConvert');
    downloadBlob(new Blob([BOM + sheetToCsv(sheet)], { type: 'text/csv;charset=utf-8' }), `${fileName || 'sheet'}-${sheet.name}.csv`);
  };"""
)
]

def digest(s: str) -> str:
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
    ap = argparse.ArgumentParser(description="Defer heavy SheetEditor dependencies")
    group = ap.add_mutually_exclusive_group(required=True)
    group.add_argument("--check", action="store_true")
    group.add_argument("--apply", action="store_true")
    args = ap.parse_args()
    if not TARGET.is_file():
        print("ERROR: Run from digitaloffice-0.8 project root; SheetEditor.tsx not found.")
        return 2
    src = TARGET.read_text(encoding="utf-8")
    if MARKER in src:
        print("Stage 3 patch is already applied.")
        return 0
    out = src
    for old, new in REPLACEMENTS:
        count = out.count(old)
        if count != 1:
            print(f"ERROR: expected one source anchor, found {count}: {old[:100]!r}")
            print("No files changed. Share the current SheetEditor.tsx imports/section for a tailored patch.")
            return 3
        out = out.replace(old, new, 1)
    # Add marker immediately before the component declaration.
    anchor = "export default function SheetEditor() {"
    if out.count(anchor) != 1:
        print("ERROR: SheetEditor component declaration anchor mismatch. No files changed.")
        return 3
    out = out.replace(anchor, MARKER + "\n" + anchor, 1)

    print("Stage 3 preflight")
    print(f"- {TARGET.relative_to(ROOT)}")
    print(f"- SHA256 before: {digest(src)}")
    print(f"- SHA256 after : {digest(out)}")
    print("- Deferred: Univer engine/preset/locale and XLSX conversion module.")
    if args.check:
        print("CHECK ONLY: no files changed.")
        return 0

    backup = TARGET.with_name(TARGET.name + ".stage3-" + datetime.now().strftime("%Y%m%d-%H%M%S") + ".bak")
    backup.write_text(src, encoding="utf-8")
    atomic_write(TARGET, out)
    print(f"APPLIED. Backup: {backup.relative_to(ROOT)}")
    print("Run npm run build and compare the SheetEditor and async chunk sizes.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

