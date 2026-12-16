import type { Editor } from '@tiptap/react';
import type { ReactNode } from 'react';
import { pickFile } from '../../lib/files';
import { FONTS, MARGINS, SIZES, type MarginKey } from './extensions';

function Btn({ onClick, active, title, children, disabled }: {
  onClick: () => void; active?: boolean; title: string; children: ReactNode; disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`h-9 min-w-9 rounded px-2 text-sm disabled:opacity-40 ${active ? 'bg-indigo-100 text-indigo-700' : 'text-slate-700 hover:bg-slate-100'}`}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-1 h-6 w-px bg-slate-200" />;
const sel = 'h-9 max-w-full rounded border border-slate-200 bg-white px-2 text-sm';

export function WriterToolbar({ editor, margin, onMargin }: { editor: Editor | null; margin: MarginKey; onMargin: (m: MarginKey) => void }) {
  if (!editor) return null;
  const chain = () => editor.chain().focus();
  const ts = editor.getAttributes('textStyle');

  const blockType = editor.isActive('heading', { level: 1 }) ? 'h1'
    : editor.isActive('heading', { level: 2 }) ? 'h2'
    : editor.isActive('heading', { level: 3 }) ? 'h3' : 'p';

  const setBlock = (v: string) => {
    if (v === 'p') chain().setParagraph().run();
    else chain().toggleHeading({ level: Number(v.slice(1)) as 1 | 2 | 3 }).run();
  };

  const addLink = () => {
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = prompt('Link URL', prev ?? 'https://');
    if (url === null) return;
    if (url === '') chain().extendMarkRange('link').unsetLink().run();
    else chain().extendMarkRange('link').setLink({ href: url }).run();
  };

  const addImage = async () => {
    const [file] = await pickFile('image/png,image/jpeg,image/gif');
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert('Please use an image under 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => chain().setImage({ src: String(reader.result), alt: file.name }).run();
    reader.readAsDataURL(file);
  };

  const inTable = editor.isActive('table');

  return (
    <div className="flex flex-wrap items-center gap-1 px-2 py-2">
      <Btn title="Undo" onClick={() => chain().undo().run()} disabled={!editor.can().undo()}>↶</Btn>
      <Btn title="Redo" onClick={() => chain().redo().run()} disabled={!editor.can().redo()}>↷</Btn>
      <Sep />
      <select className={sel} value={blockType} onChange={(e) => setBlock(e.target.value)} title="Style">
        <option value="p">Normal text</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>
      <select
        className={sel}
        value={(ts.fontFamily as string) ?? ''}
        onChange={(e) => (e.target.value ? chain().setFontFamily(e.target.value).run() : chain().unsetFontFamily().run())}
        title="Font"
      >
        <option value="">Default font</option>
        {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
      </select>
      <select
        className={sel}
        value={(ts.fontSize as string) ?? ''}
        onChange={(e) => chain().setMark('textStyle', { fontSize: e.target.value || null }).removeEmptyTextStyle().run()}
        title="Font size"
      >
        <option value="">11pt</option>
        {SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <Sep />
      <Btn title="Bold (Ctrl+B)" active={editor.isActive('bold')} onClick={() => chain().toggleBold().run()}><b>B</b></Btn>
      <Btn title="Italic (Ctrl+I)" active={editor.isActive('italic')} onClick={() => chain().toggleItalic().run()}><i>I</i></Btn>
      <Btn title="Underline (Ctrl+U)" active={editor.isActive('underline')} onClick={() => chain().toggleUnderline().run()}><u>U</u></Btn>
      <Btn title="Strikethrough" active={editor.isActive('strike')} onClick={() => chain().toggleStrike().run()}><s>S</s></Btn>
      <label title="Text colour" className="flex h-8 cursor-pointer items-center rounded px-1 hover:bg-slate-100">
        <span className="text-sm font-semibold" style={{ color: (ts.color as string) ?? '#000' }}>A</span>
        <input type="color" className="h-0 w-0 opacity-0" value={(ts.color as string) ?? '#000000'} onChange={(e) => chain().setColor(e.target.value).run()} />
      </label>
      <Sep />
      <Btn title="Align left" active={editor.isActive({ textAlign: 'left' })} onClick={() => chain().setTextAlign('left').run()}>⯇</Btn>
      <Btn title="Align centre" active={editor.isActive({ textAlign: 'center' })} onClick={() => chain().setTextAlign('center').run()}>≡</Btn>
      <Btn title="Align right" active={editor.isActive({ textAlign: 'right' })} onClick={() => chain().setTextAlign('right').run()}>⯈</Btn>
      <Btn title="Justify" active={editor.isActive({ textAlign: 'justify' })} onClick={() => chain().setTextAlign('justify').run()}>☰</Btn>
      <Sep />
      <Btn title="Bulleted list" active={editor.isActive('bulletList')} onClick={() => chain().toggleBulletList().run()}>• List</Btn>
      <Btn title="Numbered list" active={editor.isActive('orderedList')} onClick={() => chain().toggleOrderedList().run()}>1. List</Btn>
      <Btn title="Quote" active={editor.isActive('blockquote')} onClick={() => chain().toggleBlockquote().run()}>❝</Btn>
      <Sep />
      <Btn title="Link" active={editor.isActive('link')} onClick={addLink}>Link</Btn>
      <Btn title="Insert image" onClick={addImage}>Image</Btn>
      <Btn title="Insert table" onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Table</Btn>
      {inTable && (
        <>
          <Btn title="Add row below" onClick={() => chain().addRowAfter().run()}>+Row</Btn>
          <Btn title="Add column right" onClick={() => chain().addColumnAfter().run()}>+Col</Btn>
          <Btn title="Delete row" onClick={() => chain().deleteRow().run()}>-Row</Btn>
          <Btn title="Delete column" onClick={() => chain().deleteColumn().run()}>-Col</Btn>
          <Btn title="Merge / split cells" onClick={() => chain().mergeOrSplit().run()}>Merge</Btn>
          <Btn title="Delete table" onClick={() => chain().deleteTable().run()}>✕Table</Btn>
        </>
      )}
      <Btn title="Horizontal line" onClick={() => chain().setHorizontalRule().run()}>―</Btn>
      <Sep />
      <select className={sel} value={margin} onChange={(e) => onMargin(e.target.value as MarginKey)} title="Page margins">
        {(Object.keys(MARGINS) as MarginKey[]).map((k) => <option key={k} value={k}>Margins: {MARGINS[k].label}</option>)}
      </select>
    </div>
  );
}
