import { EditorContent, useEditor } from '@tiptap/react';
import mammoth from 'mammoth';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { EditorShell } from '../../components/EditorShell';
import { Menu } from '../../components/Menu';
import { SaveDialog } from '../../components/SaveDialog';
import { Button } from '../../components/ui';
import type { WriterContent } from '../../lib/fileExport';
import { baseName, downloadBlob, drafts, pickFile } from '../../lib/files';
import { fileStore, parseFileParam, type FileMeta } from '../../lib/fileStore';
import { buildDocx, type JNode } from './docxExport';
import { MARGINS, writerExtensions, type MarginKey } from './extensions';
import { WriterToolbar } from './WriterToolbar';

const DRAFT_KEY = 'writer';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface WriterDraft {
  json: JNode;
  margin: MarginKey;
  file?: FileMeta | null;
}

const WELCOME = `<h1>Untitled document</h1><p>Start typing here. Click <b>Save</b> to keep this document in My Files.</p>`;

export default function WriterEditor() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [fileName, setFileName] = useState('Untitled document');
  const [margin, setMargin] = useState<MarginKey>('normal');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<FileMeta | null>(null);
  const [dialog, setDialog] = useState<'save' | 'saveAs' | null>(null);
  const saveTimer = useRef<number>();
  const nameRef = useRef(fileName);
  const marginRef = useRef(margin);
  const fileRef = useRef(file);
  nameRef.current = fileName;
  marginRef.current = margin;
  fileRef.current = file;

  const editor = useEditor({
    extensions: writerExtensions,
    content: WELCOME,
    onUpdate: ({ editor: ed }) => {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        drafts
          .save<WriterDraft>(DRAFT_KEY, nameRef.current, { json: ed.getJSON() as JNode, margin: marginRef.current, file: fileRef.current })
          .then(() => setStatus(`Draft kept in this browser ${new Date().toLocaleTimeString()}`))
          .catch(() => undefined);
      }, 1500);
    },
  });

  const fileParam = params.get('file');
  const isNew = params.get('new') === '1';

  // ?file=place:id opens a saved file, ?new=1 starts blank, otherwise recover the draft.
  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    const ref = parseFileParam(fileParam);
    // After Save we put ?file= in the URL; that file is already open, so don't reload it.
    const cur = fileRef.current;
    if (ref && cur && cur.id === ref.id && cur.place === ref.place) return;
    (async () => {
      if (ref) {
        try {
          const f = await fileStore.open(ref.place, ref.id);
          if (cancelled) return;
          if (f.meta.type !== 'WRITER') throw new Error('This file is not a document');
          const c = f.data as WriterContent;
          editor.commands.setContent(c.json ?? c.html ?? '<p></p>');
          setMargin(c.margin ?? 'normal');
          setFile(f.meta);
          setFileName(f.meta.title);
          setStatus(`Opened from ${f.meta.place === 'cloud' ? 'My Cloud' : 'this browser'}`);
          return;
        } catch (e) {
          if (!cancelled) setStatus(`Could not open file: ${(e as Error).message}`);
        }
      }
      if (isNew) {
        await drafts.clear(DRAFT_KEY);
        if (!cancelled) editor.commands.setContent('<p></p>');
        return;
      }
      const d = await drafts.load<WriterDraft>(DRAFT_KEY).catch(() => undefined);
      if (cancelled || !d?.data?.json) return;
      editor.commands.setContent(d.data.json);
      setFileName(d.name);
      setMargin(d.data.margin ?? 'normal');
      setFile(d.data.file ?? null);
      setStatus(`Recovered unsaved work from ${new Date(d.savedAt).toLocaleString()}`);
    })();
    return () => {
      cancelled = true;
    };
  }, [editor, fileParam, isNew]);

  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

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

  const newDoc = async () => {
    if (!confirm('Start a new blank document? Unsaved changes will be lost.')) return;
    await drafts.clear(DRAFT_KEY);
    editor?.commands.setContent('<p></p>');
    setFile(null);
    setFileName('Untitled document');
    setParams({});
    setStatus('');
  };

  const openFromComputer = async () => {
    const [f] = await pickFile('.docx,.html,.htm,.txt');
    if (!f || !editor) return;
    try {
      const lower = f.name.toLowerCase();
      if (lower.endsWith('.docx')) {
        const result = await mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() });
        editor.commands.setContent(result.value);
      } else if (lower.endsWith('.txt')) {
        const text = await f.text();
        editor.commands.setContent({
          type: 'doc',
          content: text.split(/\r?\n/).map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] })),
        });
      } else {
        editor.commands.setContent(await f.text());
      }
      setFile(null);
      setFileName(baseName(f.name));
      setParams({});
      setStatus(`Opened ${f.name}. Some Word formatting may be simplified. Click Save to keep it in My Files.`);
    } catch (e) {
      alert(`Could not open this file: ${(e as Error).message}`);
    }
  };

  const exportDocx = async () => {
    if (!editor) return;
    setBusy(true);
    try {
      const blob = await buildDocx(editor.getJSON() as JNode, MARGINS[margin].mm);
      downloadBlob(blob, `${fileName || 'document'}.docx`, DOCX_MIME);
    } catch (e) {
      alert(`DOCX export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportHtml = () => {
    if (!editor) return;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${fileName}</title></head><body>${editor.getHTML()}</body></html>`;
    downloadBlob(new Blob([html], { type: 'text/html' }), `${fileName || 'document'}.html`);
  };

  const onSaved = (m: FileMeta) => {
    setFile(m);
    setFileName(m.title);
    setParams({ file: `${m.place}:${m.id}` }, { replace: true });
    setStatus(`Saved to ${m.place === 'cloud' ? 'My Cloud' : 'this browser'} at ${new Date().toLocaleTimeString()}`);
  };

  const padding = `${MARGINS[margin].mm}mm`;

  return (
    <EditorShell
      product="Writer"
      color="bg-sky-600"
      fileName={fileName}
      onFileNameChange={setFileName}
      status={status}
      toolbar={<WriterToolbar editor={editor} margin={margin} onMargin={setMargin} />}
      actions={
        <>
          <Menu label="File" items={[
            { label: 'New document', onClick: newDoc },
            { label: 'Open from computer...', hint: '.docx .txt', onClick: openFromComputer },
            { label: 'Open from My Files', onClick: () => navigate('/files') },
            { label: 'Save', hint: 'Ctrl+S', onClick: () => setDialog('save'), divider: true },
            { label: 'Save a copy...', onClick: () => setDialog('saveAs') },
            { label: 'Print', hint: 'Ctrl+P', onClick: () => window.print(), divider: true },
          ]} />
          <Button variant="secondary" onClick={() => setDialog('save')}>Save</Button>
          <Menu primary label={busy ? 'Exporting...' : 'Download'} items={[
            { label: 'Word document (.docx)', onClick: exportDocx },
            { label: 'PDF', hint: 'via print dialog', onClick: () => window.print() },
            { label: 'Web page (.html)', onClick: exportHtml },
          ]} />
        </>
      }
    >
      <div className="h-full overflow-y-auto">
        <div className="do-page print-area" style={{ padding }}>
          <EditorContent editor={editor} />
        </div>
      </div>
      <SaveDialog
        key={dialog ?? 'closed'}
        open={dialog !== null}
        saveAs={dialog === 'saveAs'}
        onClose={() => setDialog(null)}
        type="WRITER"
        defaultTitle={fileName}
        current={file}
        getData={(): WriterContent => {
          if (!editor) throw new Error('Editor is not ready yet');
          return { json: editor.getJSON() as JNode, margin };
        }}
        onSaved={onSaved}
      />
    </EditorShell>
  );
}
