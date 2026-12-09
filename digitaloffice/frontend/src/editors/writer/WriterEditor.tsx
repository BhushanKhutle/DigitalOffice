import { EditorContent, useEditor } from '@tiptap/react';
import mammoth from 'mammoth';
import { useEffect, useRef, useState } from 'react';
import { EditorShell } from '../../components/EditorShell';
import { Button } from '../../components/ui';
import { baseName, downloadBlob, drafts, pickFile } from '../../lib/files';
import { buildDocx, type JNode } from './docxExport';
import { MARGINS, writerExtensions, type MarginKey } from './extensions';
import { WriterToolbar } from './WriterToolbar';

const DRAFT_KEY = 'writer';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface WriterDraft {
  json: JNode;
  margin: MarginKey;
}

const WELCOME = `<h1>Untitled document</h1><p>Start typing here. Your work is saved in this browser automatically and never uploaded.</p>`;

export default function WriterEditor() {
  const [fileName, setFileName] = useState('Untitled document');
  const [margin, setMargin] = useState<MarginKey>('normal');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const saveTimer = useRef<number>();
  const nameRef = useRef(fileName);
  const marginRef = useRef(margin);
  nameRef.current = fileName;
  marginRef.current = margin;

  const editor = useEditor({
    extensions: writerExtensions,
    content: WELCOME,
    onUpdate: ({ editor: ed }) => {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        drafts
          .save<WriterDraft>(DRAFT_KEY, nameRef.current, { json: ed.getJSON() as JNode, margin: marginRef.current })
          .then(() => setStatus(`Draft saved locally ${new Date().toLocaleTimeString()}`))
          .catch(() => undefined);
      }, 1500);
    },
  });

  // Draft recovery
  useEffect(() => {
    if (!editor) return;
    drafts.load<WriterDraft>(DRAFT_KEY).then((d) => {
      if (d?.data?.json) {
        editor.commands.setContent(d.data.json);
        setFileName(d.name);
        setMargin(d.data.margin ?? 'normal');
        setStatus(`Recovered draft from ${new Date(d.savedAt).toLocaleString()}`);
      }
    }).catch(() => undefined);
  }, [editor]);

  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  const newDoc = async () => {
    if (!confirm('Start a new blank document? Unsaved changes will be lost.')) return;
    await drafts.clear(DRAFT_KEY);
    editor?.commands.setContent('<p></p>');
    setFileName('Untitled document');
    setStatus('');
  };

  const open = async () => {
    const [file] = await pickFile('.docx,.html,.htm,.txt');
    if (!file || !editor) return;
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.docx')) {
        const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
        editor.commands.setContent(result.value);
        if (result.messages.length) setStatus('Opened - some Word formatting may be simplified');
      } else if (lower.endsWith('.txt')) {
        const text = await file.text();
        editor.commands.setContent({
          type: 'doc',
          content: text.split(/\r?\n/).map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] })),
        });
      } else {
        editor.commands.setContent(await file.text());
      }
      setFileName(baseName(file.name));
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
          <Button variant="ghost" onClick={newDoc}>New</Button>
          <Button variant="secondary" onClick={open}>Open</Button>
          <Button variant="secondary" onClick={exportHtml}>HTML</Button>
          <Button variant="secondary" onClick={() => window.print()} title="Use 'Save as PDF' in the print dialog">PDF</Button>
          <Button onClick={exportDocx} disabled={busy}>{busy ? 'Exporting...' : 'Download .docx'}</Button>
        </>
      }
    >
      <div className="h-full overflow-y-auto">
        <div className="do-page print-area" style={{ padding }}>
          <EditorContent editor={editor} />
        </div>
      </div>
    </EditorShell>
  );
}
