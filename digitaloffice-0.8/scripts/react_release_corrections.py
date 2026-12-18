#!/usr/bin/env python3
from __future__ import annotations
import argparse, hashlib, os, tempfile
from datetime import datetime
from pathlib import Path

# Run from digitaloffice-0.8:
#   python3 scripts/react_release_corrections.py --check
#   python3 scripts/react_release_corrections.py --apply
# Only edits SheetEditor.tsx and index.css. No backend or business logic changes.

ROOT = Path.cwd()
SHEET = ROOT / "frontend/src/editors/sheet/SheetEditor.tsx"
CSS = ROOT / "frontend/src/index.css"
SHEET_MARKER = "// DIGITALOFFICE_RELEASE_CORRECTION_SHEET_V1"
CSS_MARKER = "/* DIGITALOFFICE_RELEASE_CORRECTION_PRINT_PAGE_V1 */"

OLD_MOUNT = """  const mount = useCallback(async (data?: Partial<WorkbookSnapshot>) => {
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

NEW_MOUNT = """  const mount = useCallback(async (data?: Partial<WorkbookSnapshot>): Promise<boolean> => {
    const host = hostRef.current;
    if (!host) return false;
    const sequence = ++mountSequenceRef.current;
    instRef.current?.univer.dispose();
    instRef.current = null;
    host.innerHTML = '';
    setStatus('Loading spreadsheet editor...');

    try {
      // Keep the large spreadsheet engine out of the initial editor chunk.
      const [{ createUniver, defaultTheme, LocaleType, merge },
        { UniverSheetsCorePreset }, { default: sheetsCoreEnUS }] = await Promise.all([
        import('@univerjs/presets'),
        import('@univerjs/presets/preset-sheets-core'),
        import('@univerjs/presets/preset-sheets-core/locales/en-US'),
      ]);

      // Ignore stale async mounts (e.g. rapid file changes or route navigation).
      if (sequence !== mountSequenceRef.current || hostRef.current !== host) return false;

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
      setStatus('Spreadsheet ready');
      return true;
    } catch (e) {
      if (sequence === mountSequenceRef.current && hostRef.current === host) {
        host.innerHTML = '';
        setStatus(`Could not load spreadsheet editor: ${(e as Error).message}`);
      }
      return false;
    }
  }, []);"""

REPLACEMENTS = [
("""          mount(f.data as WorkbookSnapshot);
          setStatus(`Opened from ${f.meta.place === 'cloud' ? 'My Cloud' : 'this browser'}`);""",
 """          const mounted = await mount(f.data as WorkbookSnapshot);
          if (cancelled) return;
          if (mounted) setStatus(`Opened from ${f.meta.place === 'cloud' ? 'My Cloud' : 'this browser'}`);"""),
("""        if (!cancelled) mount();
        return;""",
 """        if (!cancelled) await mount();
        return;"""),
("""        mount(d.data.snap);
        setStatus(`Recovered unsaved work from ${new Date(d.savedAt).toLocaleString()}`);""",
 """        const mounted = await mount(d.data.snap);
        if (cancelled) return;
        if (mounted) setStatus(`Recovered unsaved work from ${new Date(d.savedAt).toLocaleString()}`);"""),
("""      } else {
        mount();
      }""",
 """      } else {
        await mount();
      }"""),
("""    mount();
    setStatus('');""",
 """    await mount();
    setStatus('');"""),
("""      mount(data);
      setStatus(`Opened ${f.name}. Click Save to keep it in My Files.`);""",
 """      const mounted = await mount(data);
      if (!mounted) return;
      setStatus(`Opened ${f.name}. Click Save to keep it in My Files.`);"""),
]

CSS_BLOCK = """/* DIGITALOFFICE_RELEASE_CORRECTION_PRINT_PAGE_V1 */
/* Explicit PDF page selection; existing 12mm document padding remains the content margin. */
@media print {
  .a4-print-area { page: digitaloffice-a4; }
  .letter-print-area { page: digitaloffice-letter; }
}
@page digitaloffice-a4 {
  size: A4 portrait;
  margin: 0;
}
@page digitaloffice-letter {
  size: Letter portrait;
  margin: 0;
}
"""

def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()

def atomic_write(path, value):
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

def main():
    parser = argparse.ArgumentParser(description="DigitalOffice release corrections")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--check", action="store_true")
    group.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    if not SHEET.is_file() or not CSS.is_file():
        print("ERROR: Run from digitaloffice-0.8 project root.")
        return 2

    old_sheet = SHEET.read_text(encoding="utf-8")
    old_css = CSS.read_text(encoding="utf-8")
    if SHEET_MARKER in old_sheet and CSS_MARKER in old_css:
        print("Both corrections already applied; no changes made.")
        return 0
    if SHEET_MARKER in old_sheet or CSS_MARKER in old_css:
        print("ERROR: Partial marker state; inspect files before proceeding. No changes made.")
        return 3
    if old_sheet.count(OLD_MOUNT) != 1:
        print("ERROR: Stage 3 async mount anchor mismatch. No changes made.")
        return 3

    new_sheet = old_sheet.replace(OLD_MOUNT, NEW_MOUNT, 1)
    for old, new in REPLACEMENTS:
        if new_sheet.count(old) != 1:
            print("ERROR: A mount caller anchor did not match exactly once. No changes made.")
            return 3
        new_sheet = new_sheet.replace(old, new, 1)
    stage3 = "// DIGITALOFFICE_STAGE3_SHEET_LAZY_LOADING_V1"
    if new_sheet.count(stage3) != 1:
        print("ERROR: Stage 3 marker missing. No changes made.")
        return 3
    new_sheet = new_sheet.replace(stage3, stage3 + "\n" + SHEET_MARKER, 1)
    new_css = old_css.rstrip() + "\n\n" + CSS_BLOCK

    print("Release correction preflight")
    for path, before, after in ((SHEET, old_sheet, new_sheet), (CSS, old_css, new_css)):
        print(f"- {path.relative_to(ROOT)}")
        print(f"  SHA256 before: {digest(before)}")
        print(f"  SHA256 after : {digest(after)}")
    if args.check:
        print("CHECK ONLY: no files changed.")
        return 0

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backups = []
    for path, original in ((SHEET, old_sheet), (CSS, old_css)):
        backup = path.with_name(path.name + f".release-correction-{stamp}.bak")
        backup.write_text(original, encoding="utf-8")
        backups.append(backup)
    try:
        atomic_write(SHEET, new_sheet)
        atomic_write(CSS, new_css)
    except Exception:
        print("Write failed; restore from these backups if necessary:")
        for backup in backups:
            print(backup)
        raise
    print("APPLIED. Backups:")
    for backup in backups:
        print(f"- {backup.relative_to(ROOT)}")
    print("Next: npm run build, git diff --check, then test spreadsheet load and A4/Letter Save as PDF.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

