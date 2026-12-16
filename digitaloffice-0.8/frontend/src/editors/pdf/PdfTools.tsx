import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { EditorShell } from '../../components/EditorShell';
import { Menu } from '../../components/Menu';
import { SaveDialog } from '../../components/SaveDialog';
import { Button } from '../../components/ui';
import { baseName, downloadBlob, pickFile } from '../../lib/files';
import { fileStore, parseFileParam, type FileMeta } from '../../lib/fileStore';
import { AnnotationLayer, type Tool } from './AnnotationLayer';
import { PdfCanvas } from './PdfCanvas';
import { buildPdf, loadPdf, loadPdfBytes, newKey, pageText, parseRanges, type Annot, type PageRef, type SourceFile } from './pdfOps';

const TOOLS: { id: Tool; label: string; title: string }[] = [
  { id: 'none', label: 'View', title: 'View only (no annotation)' },
  { id: 'highlight', label: 'Highlight', title: 'Drag to highlight an area' },
  { id: 'box', label: 'Box', title: 'Drag to draw a red box' },
  { id: 'text', label: 'Text', title: 'Click where the text should start' },
  { id: 'erase', label: 'Eraser', title: 'Click an annotation to remove it' },
];

const PDF_MIME = 'application/pdf';
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

export default function PdfTools() {
  const [files, setFiles] = useState<SourceFile[]>([]);
  const [pages, setPages] = useState<PageRef[]>([]);
  const [current, setCurrent] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [fileName, setFileName] = useState('document');
  const [busy, setBusy] = useState('');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<number[] | null>(null);
  const [ranges, setRanges] = useState('');
  const [tool, setTool] = useState<Tool>('none');
  const [textSize, setTextSize] = useState(12);

  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [file, setFile] = useState<FileMeta | null>(null);
  const [dialog, setDialog] = useState<'save' | 'saveAs' | null>(null);

  const setAnnots = (key: string, annots: Annot[]) =>
    setPages((ps) => ps.map((p) => (p.key === key ? { ...p, annots } : p)));
  const totalAnnots = pages.reduce((a, p) => a + p.annots.length, 0);

  const loadInto = (loaded: SourceFile[], replace: boolean) => {
    const base = replace ? 0 : files.length;
    const newPages: PageRef[] = loaded.flatMap((f, i) =>
      Array.from({ length: f.doc.numPages }, (_, p) => ({ key: newKey(), file: base + i, page: p, rotation: 0, annots: [] })),
    );
    if (replace) {
      files.forEach((f) => f.doc.destroy());
      setFiles(loaded);
      setPages(newPages);
      setCurrent(0);
      setChecked(new Set());
    } else {
      setFiles((fs) => [...fs, ...loaded]);
      setPages((ps) => [...ps, ...newPages]);
    }
    setHits(null);
  };

  // ?file=place:id opens a PDF saved in My Files
  const fileParam = params.get('file');
  useEffect(() => {
    const ref = parseFileParam(fileParam);
    if (!ref || (file && file.id === ref.id && file.place === ref.place)) return;
    let cancelled = false;
    setBusy('Opening...');
    fileStore.open(ref.place, ref.id)
      .then(async (f) => {
        if (f.meta.type !== 'PDF' || !f.bytes) throw new Error('This file is not a PDF');
        const src = await loadPdfBytes(`${f.meta.title}.pdf`, f.bytes);
        if (cancelled) return;
        loadInto([src], true);
        setFile(f.meta);
        setFileName(f.meta.title);
      })
      .catch((e) => !cancelled && alert(`Could not open file: ${(e as Error).message}`))
      .finally(() => !cancelled && setBusy(''));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileParam]);

  const onSaved = (m: FileMeta) => {
    setFile(m);
    setFileName(m.title);
    setParams({ file: `${m.place}:${m.id}` }, { replace: true });
    setBusy('');
  };

  const addFiles = async (replace: boolean) => {
    const picked = await pickFile('application/pdf,.pdf', true);
    if (!picked.length) return;
    setBusy('Opening...');
    try {
      const loaded = await Promise.all(picked.map(loadPdf));
      if (replace) {
        setFile(null);
        setParams({});
        setFileName(baseName(picked[0].name));
      }
      loadInto(loaded, replace);
    } catch (e) {
      alert(`Could not open PDF: ${(e as Error).message}`);
    } finally {
      setBusy('');
    }
  };

  const rotate = (key: string, delta: number) =>
    setPages((ps) => ps.map((p) => (p.key === key ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p)));

  const move = (idx: number, dir: -1 | 1) =>
    setPages((ps) => {
      const j = idx + dir;
      if (j < 0 || j >= ps.length) return ps;
      const copy = [...ps];
      [copy[idx], copy[j]] = [copy[j], copy[idx]];
      return copy;
    });

  const remove = (key: string) => {
    setPages((ps) => ps.filter((p) => p.key !== key));
    setCurrent((c) => Math.max(0, Math.min(c, pages.length - 2)));
  };

  const toggle = (key: string) =>
    setChecked((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const save = async (subset: PageRef[], name: string) => {
    if (!subset.length) return;
    setBusy('Building PDF...');
    try {
      const bytes = await buildPdf(files, subset);
      downloadBlob(bytes, name, PDF_MIME);
    } catch (e) {
      alert(`Could not build PDF: ${(e as Error).message}`);
    } finally {
      setBusy('');
    }
  };

  const splitByRanges = async () => {
    try {
      const groups = parseRanges(ranges, pages.length);
      for (const [i, g] of groups.entries()) {
        await save(g.map((idx) => pages[idx]), `${fileName}-part${i + 1}.pdf`);
      }
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const search = async () => {
    const q = query.trim().toLowerCase();
    if (!q) {
      setHits(null);
      return;
    }
    setBusy('Searching...');
    const found: number[] = [];
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      const text = (await pageText(files[p.file].doc, p.page)).toLowerCase();
      if (text.includes(q)) found.push(i);
    }
    setHits(found);
    if (found.length) setCurrent(found[0]);
    setBusy('');
  };

  const cur = pages[current];

  const saveDialog = (
    <SaveDialog
      key={dialog ?? 'closed'}
      open={dialog !== null}
      saveAs={dialog === 'saveAs'}
      onClose={() => setDialog(null)}
      type="PDF"
      defaultTitle={fileName}
      current={file}
      getData={async () => {
        setBusy('Building PDF...');
        try {
          return await buildPdf(files, pages); // includes rotation, order, deletions, merges and annotations
        } finally {
          setBusy('');
        }
      }}
      onSaved={onSaved}
    />
  );

  return (
    <EditorShell
      product="PDF"
      color="bg-rose-600"
      fileName={fileName}
      onFileNameChange={setFileName}
      status={busy || (pages.length ? `${pages.length} pages${file ? ` · saved in ${file.place === 'cloud' ? 'My Cloud' : 'this browser'}` : ''}` : '')}
      actions={
        <>
          <Menu label="File" items={[
            { label: 'Open PDF from computer...', onClick: () => addFiles(true) },
            { label: 'Open from My Files', onClick: () => navigate('/files') },
            { label: 'Add PDF (merge)...', onClick: () => addFiles(false), disabled: !files.length },
            { label: 'Save', hint: 'with all edits', onClick: () => setDialog('save'), disabled: !pages.length, divider: true },
            { label: 'Save a copy...', onClick: () => setDialog('saveAs'), disabled: !pages.length },
          ]} />
          {pages.length === 0 && <Button variant="secondary" onClick={() => addFiles(true)}>Open PDF</Button>}
          <Button variant="secondary" onClick={() => setDialog('save')} disabled={!pages.length || !!busy}>Save</Button>
          <Button onClick={() => save(pages, `${fileName}.pdf`)} disabled={!pages.length || !!busy}>Download PDF</Button>
        </>
      }
      toolbar={
        pages.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
            <Button variant="ghost" onClick={() => setCurrent((c) => Math.max(0, c - 1))} disabled={current === 0}>&larr;</Button>
            <span>Page {current + 1} / {pages.length}</span>
            <Button variant="ghost" onClick={() => setCurrent((c) => Math.min(pages.length - 1, c + 1))} disabled={current >= pages.length - 1}>&rarr;</Button>
            <select className="h-8 rounded border border-slate-200 px-1" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
              {ZOOMS.map((z) => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}
            </select>
            <span className="mx-2 h-6 w-px bg-slate-200" />
            <input className="h-8 w-40 rounded border border-slate-200 px-2" placeholder="Search text" value={query}
              onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} />
            <Button variant="secondary" onClick={search}>Find</Button>
            {hits && <span className="text-xs text-slate-500">{hits.length ? `Found on page ${hits.map((h) => h + 1).join(', ')}` : 'No matches'}</span>}
            <span className="mx-2 h-6 w-px bg-slate-200" />
            <Button variant="secondary" disabled={!checked.size}
              onClick={() => save(pages.filter((p) => checked.has(p.key)), `${fileName}-selected.pdf`)}>
              Extract selected ({checked.size})
            </Button>
            <input className="h-8 w-32 rounded border border-slate-200 px-2" placeholder="e.g. 1-3, 4-6" value={ranges} onChange={(e) => setRanges(e.target.value)} />
            <Button variant="secondary" onClick={splitByRanges} disabled={!ranges.trim()}>Split</Button>
            <span className="mx-2 h-6 w-px bg-slate-200" />
            <span className="text-xs font-semibold uppercase text-slate-400">Annotate</span>
            <div className="flex rounded-md border border-slate-200 p-0.5">
              {TOOLS.map((t) => (
                <button key={t.id} title={t.title} onClick={() => setTool(t.id)}
                  className={`rounded px-2 py-1 text-xs font-medium ${tool === t.id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                  {t.label}
                </button>
              ))}
            </div>
            {tool === 'text' && (
              <select className="h-8 rounded border border-slate-200 px-1 text-xs" value={textSize} onChange={(e) => setTextSize(Number(e.target.value))} aria-label="Text size">
                {[8, 10, 12, 14, 18, 24].map((s) => <option key={s} value={s}>{s} pt</option>)}
              </select>
            )}
            <Button variant="ghost" disabled={!cur?.annots.length} title="Remove the last annotation on this page"
              onClick={() => cur && setAnnots(cur.key, cur.annots.slice(0, -1))}>Undo</Button>
            {totalAnnots > 0 && <span className="text-xs text-slate-500">{totalAnnots} annotation(s), included when you Save or Download</span>}
          </div>
        )
      }
    >
      {pages.length === 0 ? (
        <div className="grid h-full place-items-center">
          <div className="text-center">
            <p className="text-lg font-medium text-slate-700">Open a PDF to view and edit pages</p>
            <p className="mt-1 text-sm text-slate-500">Rotate, delete, reorder, merge and split - entirely in your browser.</p>
            <div className="mt-4 flex justify-center gap-2">
              <Button onClick={() => addFiles(true)}>Choose PDF file(s)</Button>
              <Button variant="secondary" onClick={() => navigate('/files')}>Open from My Files</Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex h-full min-h-0 flex-col md:flex-row">
          <aside className="flex max-h-36 w-full shrink-0 gap-2 overflow-x-auto overflow-y-hidden border-b border-slate-200 bg-slate-50 p-2 md:block md:h-full md:max-h-none md:w-56 md:overflow-x-hidden md:overflow-y-auto md:border-b-0 md:border-r md:p-3">
            {pages.map((p, i) => (
              <div key={p.key}
                className={`mb-0 w-28 shrink-0 rounded-lg border p-2 md:mb-3 md:w-auto ${i === current ? 'border-indigo-500 bg-white' : 'border-transparent'} ${hits?.includes(i) ? 'ring-2 ring-amber-400' : ''}`}>
                <button type="button" className="block w-full" onClick={() => setCurrent(i)} title={`Page ${i + 1}`}>
                  <PdfCanvas doc={files[p.file].doc} page={p.page} rotation={p.rotation} scale={0.22} className="mx-auto" />
                </button>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={checked.has(p.key)} onChange={() => toggle(p.key)} />
                    {i + 1}
                  </label>
                  <div className="flex gap-0.5">
                    <IconBtn title="Rotate left" onClick={() => rotate(p.key, -90)}>⟲</IconBtn>
                    <IconBtn title="Rotate right" onClick={() => rotate(p.key, 90)}>⟳</IconBtn>
                    <IconBtn title="Move up" onClick={() => move(i, -1)}>↑</IconBtn>
                    <IconBtn title="Move down" onClick={() => move(i, 1)}>↓</IconBtn>
                    <IconBtn title="Delete page" onClick={() => remove(p.key)}>✕</IconBtn>
                  </div>
                </div>
              </div>
            ))}
          </aside>
          <div className="min-h-0 min-w-0 flex-1 overflow-auto p-2 sm:p-4 md:p-6">
            {cur && (
              <AnnotationLayer
                doc={files[cur.file].doc}
                page={cur.page}
                rotation={cur.rotation}
                scale={zoom * 1.3}
                annots={cur.annots}
                tool={tool}
                textSize={textSize}
                onChange={(a) => setAnnots(cur.key, a)}
              />
            )}
          </div>
        </div>
      )}
      {saveDialog}
    </EditorShell>
  );
}

function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: string }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} className="rounded px-1 text-slate-600 hover:bg-slate-200">
      {children}
    </button>
  );
}
