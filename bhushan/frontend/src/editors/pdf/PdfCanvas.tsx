import { useEffect, useRef } from 'react';
import type { PdfProxy } from './pdfOps';

/** Renders one PDF page to a canvas with pdf.js. */
export function PdfCanvas({ doc, page, rotation, scale, className = '' }: {
  doc: PdfProxy;
  page: number; // 0-based
  rotation: number;
  scale: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    doc.getPage(page + 1).then((p) => {
      if (cancelled || !ref.current) return;
      const viewport = p.getViewport({ scale, rotation: (p.rotate + rotation) % 360 });
      const canvas = ref.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      task = p.render({
        canvasContext: ctx,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });
      task.promise.catch(() => undefined);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, rotation, scale]);

  return <canvas ref={ref} className={`bg-white shadow ${className}`} />;
}
