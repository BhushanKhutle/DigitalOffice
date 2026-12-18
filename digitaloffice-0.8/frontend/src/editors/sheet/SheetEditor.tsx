import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import '@univerjs/presets/lib/styles/preset-sheets-core.css';
import { EditorShell } from '../../components/EditorShell';
import { Menu } from '../../components/Menu';
import { SaveDialog } from '../../components/SaveDialog';
import { Button } from '../../components/ui';
import { baseName, downloadBlob, drafts, pickFile } from '../../lib/files';
import { fileStore, parseFileParam, type FileMeta } from '../../lib/fileStore';
import type { WorkbookSnapshot } from './xlsxConvert';

const DRAFT_KEY = 'sheet';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const BOM = String.fromCharCode(0xfeff);

// Univer's facade types change between minor versions; we use a narrow structural view.
type FWorkbook = {
  save?: () => WorkbookSnapshot;
  getSnapshot?: () => WorkbookSnapshot;
  getActiveSheet?: () => { getSheetId: () => string } | null;
};
type UniverInstance = {
  univer: { dispose: () => void };
  api: { getActiveWorkbook: () => FWorkbook | null; createUniverSheet: (d: object) => unknown };
};

interface SheetDraft { snap: WorkbookSnapshot; file: FileMeta | null }

// DIGITALOFFICE_STAGE3_SHEET_LAZY_LOADING_V1
// DIGITALOFFICE_RELEASE_CORRECTION_SHEET_V1
export default function SheetEditor() {
  const hostRef = useRef<HTMLDivElement>(null);
  const instRef = useRef<UniverInstance | null>(null);
  const mountSequenceRef = useRef(0);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [fileName, setFileName] = useState('Untitled spreadsheet');
  const [status, setStatus] = useState('');
  const [file, setFile] = useState<FileMeta | null>(null);
  const [dialog, setDialog] = useState<'save' | 'saveAs' | null>(null);
  const nameRef = useRef(fileName);
  const fileRef = useRef(file);
  nameRef.current = fileName;
  fileRef.current = file;

  const snapshot = useCallback((): WorkbookSnapshot | null => {
    const wb = instRef.current?.api.getActiveWorkbook();
    if (!wb) return null;
    return (wb.save ? wb.save() : wb.getSnapshot?.()) ?? null;
  }, []);

  const mount = useCallback(async (data?: Partial<WorkbookSnapshot>): Promise<boolean> => {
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
  }, []);

  const fileParam = params.get('file');
  const isNew = params.get('new') === '1';

  // Initial mount: ?file=place:id opens a saved file, ?new=1 starts blank, otherwise recover the draft.
  useEffect(() => {
    let cancelled = false;
    const ref = parseFileParam(fileParam);
    // After Save we put ?file= in the URL; that file is already open, so don't reload it.
    const cur = fileRef.current;
    if (ref && cur && cur.id === ref.id && cur.place === ref.place && instRef.current) return;
    const start = async () => {
      if (ref) {
        try {
          const f = await fileStore.open(ref.place, ref.id);
          if (cancelled) return;
          if (f.meta.type !== 'SHEET') throw new Error('This file is not a spreadsheet');
          setFile(f.meta);
          setFileName(f.meta.title);
          const mounted = await mount(f.data as WorkbookSnapshot);
          if (cancelled) return;
          if (mounted) setStatus(`Opened from ${f.meta.place === 'cloud' ? 'My Cloud' : 'this browser'}`);
          return;
        } catch (e) {
          if (!cancelled) setStatus(`Could not open file: ${(e as Error).message}`);
        }
      }
      if (isNew) {
        await drafts.clear(DRAFT_KEY);
        if (!cancelled) await mount();
        return;
      }
      const d = await drafts.load<SheetDraft>(DRAFT_KEY).catch(() => undefined);
      if (cancelled) return;
      if (d?.data?.snap) {
        setFileName(d.name);
        setFile(d.data.file ?? null);
        const mounted = await mount(d.data.snap);
        if (cancelled) return;
        if (mounted) setStatus(`Recovered unsaved work from ${new Date(d.savedAt).toLocaleString()}`);
      } else {
        await mount();
      }
    };
    start();
    return () => {
      cancelled = true;
    };
  }, [mount, fileParam, isNew]);

  // Dispose the spreadsheet engine only when leaving the page (mount() replaces it when loading another file).
  useEffect(() => () => {
    mountSequenceRef.current += 1;
    instRef.current?.univer.dispose();
    instRef.current = null;
  }, []);

  // Autosave a recovery draft to IndexedDB (local only)
  useEffect(() => {
    const t = setInterval(() => {
      const snap = snapshot();
      if (snap) {
        drafts.save<SheetDraft>(DRAFT_KEY, nameRef.current, { snap, file: fileRef.current })
          .then(() => setStatus((s) => (s.startsWith('Saved') ? s : `Draft kept in this browser ${new Date().toLocaleTimeString()}`)))
          .catch(() => undefined);
      }
    }, 10000);
    return () => clearInterval(t);
  }, [snapshot]);

  // Ctrl+S / Cmd+S
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setDialog('save');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const newSheet = async () => {
    if (!confirm('Start a new blank spreadsheet? Unsaved changes will be lost.')) return;
    await drafts.clear(DRAFT_KEY);
    setFile(null);
    setFileName('Untitled spreadsheet');
    setParams({});
    const mounted = await mount();
    if (mounted) setStatus('');
  };

  const openFromComputer = async () => {
    const [f] = await pickFile('.xlsx,.xls,.ods,.csv');
    if (!f) return;
    try {
      const name = baseName(f.name);
      const convert = await import('./xlsxConvert');
      const data = f.name.toLowerCase().endsWith('.csv')
        ? convert.csvToWorkbook(await f.text(), name, 'en-US')
        : convert.xlsxToWorkbook(await f.arrayBuffer(), name, 'en-US');
      setFile(null);
      setFileName(name);
      setParams({});
      const mounted = await mount(data);
      if (!mounted) return;
      setStatus(`Opened ${f.name}. Click Save to keep it in My Files.`);
    } catch (e) {
      alert(`Could not open this file: ${(e as Error).message}`);
    }
  };

  const exportXlsx = async () => {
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
  };

  const onSaved = (m: FileMeta) => {
    setFile(m);
    setFileName(m.title);
    setParams({ file: `${m.place}:${m.id}` }, { replace: true });
    setStatus(`Saved to ${m.place === 'cloud' ? 'My Cloud' : 'this browser'} at ${new Date().toLocaleTimeString()}`);
  };

  return (
    <EditorShell
      product="Sheet"
      color="bg-emerald-600"
      fileName={fileName}
      onFileNameChange={setFileName}
      status={status}
      actions={
        <>
          <Menu label="File" items={[
            { label: 'New spreadsheet', onClick: newSheet },
            { label: 'Open from computer...', hint: '.xlsx .csv', onClick: openFromComputer },
            { label: 'Open from My Files', onClick: () => navigate('/files') },
            { label: 'Save', hint: 'Ctrl+S', onClick: () => setDialog('save'), divider: true },
            { label: 'Save a copy...', onClick: () => setDialog('saveAs') },
          ]} />
          <Button variant="secondary" onClick={() => setDialog('save')}>Save</Button>
          <Menu primary label="Download" items={[
            { label: 'Excel workbook (.xlsx)', onClick: exportXlsx },
            { label: 'CSV (current sheet)', onClick: exportCsv },
          ]} />
        </>
      }
    >
      <div ref={hostRef} className="h-full min-w-0 overflow-hidden bg-white" />
      <SaveDialog
        key={dialog ?? 'closed'}
        open={dialog !== null}
        saveAs={dialog === 'saveAs'}
        onClose={() => setDialog(null)}
        type="SHEET"
        defaultTitle={fileName}
        current={file}
        getData={() => {
          const s = snapshot();
          if (!s) throw new Error('Spreadsheet is not ready yet');
          return s;
        }}
        onSaved={onSaved}
      />
    </EditorShell>
  );
}
