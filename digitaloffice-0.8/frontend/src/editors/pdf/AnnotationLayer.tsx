import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { PDFPageProxy } from 'pdfjs-dist';
import { PdfCanvas } from './PdfCanvas';
import type { Annot, PdfProxy } from './pdfOps';

export type Tool = 'none' | 'highlight' | 'box' | 'text' | 'erase';
type Viewport = ReturnType<PDFPageProxy['getViewport']>;

let annotSeq = 0;
const newId = () => `a${Date.now()}_${++annotSeq}`;

/**
 * Renders a page with an interactive annotation overlay. Coordinates are converted between screen
 * (viewport) space and PDF user space with pdf.js, so annotations stay correct at any zoom or rotation.
 */
export function AnnotationLayer({ doc, page, rotation, scale, annots, tool, textSize, onChange }: {
  doc: PdfProxy;
  page: number;
  rotation: number;
  scale: number;
  annots: Annot[];
  tool: Tool;
  textSize: number;
  onChange: (annots: Annot[]) => void;
}) {
  const [vp, setVp] = useState<Viewport | null>(null);
  const [draft, setDraft] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const overlay = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    doc.getPage(page + 1).then((p) => {
      if (!cancelled) setVp(p.getViewport({ scale, rotation: (p.rotate + rotation) % 360 }));
    });
    return () => {
      cancelled = true;
    };
  }, [doc, page, rotation, scale]);

  const local = (
      e: ReactPointerEvent<HTMLDivElement> | ReactMouseEvent<HTMLDivElement>
    ) => {
    const r = overlay.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toPdf = (x: number, y: number) => vp!.convertToPdfPoint(x, y) as [number, number];

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!vp || (tool !== 'highlight' && tool !== 'box')) return;
    const { x, y } = local(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraft({ x1: x, y1: y, x2: x, y2: y });
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draft) return;
    const { x, y } = local(e);
    setDraft({ ...draft, x2: x, y2: y });
  };
  const onUp = () => {
    if (!draft || !vp) return;
    if (Math.abs(draft.x2 - draft.x1) > 4 && Math.abs(draft.y2 - draft.y1) > 4) {
      const [ax, ay] = toPdf(draft.x1, draft.y1);
      const [bx, by] = toPdf(draft.x2, draft.y2);
      onChange([...annots, { id: newId(), kind: tool as 'highlight' | 'box', rect: [ax, ay, bx, by] }]);
    }
    setDraft(null);
  };
  const onClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!vp || tool !== 'text') return;
    const { x, y } = local(e);
    const text = prompt('Text to add (Latin characters only in the downloaded PDF)');
    if (!text?.trim()) return;
    // Store the baseline point: one line below where the user clicked.
    const at = toPdf(x, y + textSize * scale);
    onChange([...annots, { id: newId(), kind: 'text', at, text, size: textSize, rot: vp.rotation }]);
  };
  const erase = (id: string) => {
    if (tool === 'erase') onChange(annots.filter((a) => a.id !== id));
  };

  const cursor = tool === 'text' ? 'text' : tool === 'erase' ? 'not-allowed' : tool === 'none' ? 'default' : 'crosshair';

  return (
    <div className="relative mx-auto w-fit">
      <PdfCanvas doc={doc} page={page} rotation={rotation} scale={scale} className="block" />
      {vp && (
        <div
          ref={overlay}
          className="absolute left-0 top-0 select-none"
          style={{ width: Math.floor(vp.width), height: Math.floor(vp.height), cursor, touchAction: tool === 'highlight' || tool === 'box' ? 'none' : 'manipulation', pointerEvents: tool === 'none' ? 'none' : 'auto' }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onClick={onClick}
        >
          {annots.map((a) => {
            if (a.kind === 'text') {
              const [x, y] = vp.convertToViewportPoint(a.at[0], a.at[1]);
              const turn = (((vp.rotation - a.rot) % 360) + 360) % 360;
              return (
                <div key={a.id} onClick={(e) => { e.stopPropagation(); erase(a.id); }}
                  className={`absolute whitespace-pre leading-tight ${tool === 'erase' ? 'outline outline-1 outline-rose-400' : ''}`}
                  style={{ left: x, top: y, fontSize: a.size * scale, color: '#1a1a8c', fontFamily: 'Helvetica, Arial, sans-serif',
                    transformOrigin: '0 0', transform: `rotate(${turn}deg) translateY(-85%)` }}>
                  {a.text}
                </div>
              );
            }
            const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect);
            return (
              <div key={a.id} onClick={(e) => { e.stopPropagation(); erase(a.id); }}
                className="absolute"
                style={{
                  left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1),
                  background: a.kind === 'highlight' ? 'rgba(255,235,59,0.4)' : undefined,
                  border: a.kind === 'box' ? '1.5px solid rgb(220,38,38)' : undefined,
                  outline: tool === 'erase' ? '1px dashed rgb(244,63,94)' : undefined,
                }} />
            );
          })}
          {draft && (
            <div className="absolute"
              style={{
                left: Math.min(draft.x1, draft.x2), top: Math.min(draft.y1, draft.y2),
                width: Math.abs(draft.x2 - draft.x1), height: Math.abs(draft.y2 - draft.y1),
                background: tool === 'highlight' ? 'rgba(255,235,59,0.4)' : undefined,
                border: tool === 'box' ? '1.5px dashed rgb(220,38,38)' : undefined,
              }} />
          )}
        </div>
      )}
    </div>
  );
}
