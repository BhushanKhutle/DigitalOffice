import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfProxy = pdfjs.PDFDocumentProxy;

export interface SourceFile {
  name: string;
  bytes: Uint8Array; // original bytes, kept for pdf-lib
  doc: PdfProxy; // pdf.js document, for rendering/search
}

/**
 * Annotation stored in PDF user-space coordinates of the source page (independent of zoom and rotation).
 * Annotations are "flattened" into the page content on download, so every PDF reader shows them.
 */
export type Annot =
  | { id: string; kind: 'highlight' | 'box'; rect: [number, number, number, number] }
  | { id: string; kind: 'text'; at: [number, number]; text: string; size: number; rot: number };

/** One page in the working document: which source file/page it came from, plus extra rotation. */
export interface PageRef {
  key: string;
  file: number;
  page: number; // 0-based index in the source file
  rotation: number; // additional clockwise rotation: 0/90/180/270
  annots: Annot[];
}

const HIGHLIGHT = rgb(1, 0.92, 0.23);
const BOX = rgb(0.86, 0.15, 0.15);
const TEXT = rgb(0.1, 0.1, 0.55);

/** Standard PDF fonts only cover Latin-1; replace anything else so export never fails. */
const winAnsiSafe = (s: string) => s.replace(/[^\n\x20-\x7E\xA0-\xFF]/g, '?');

function drawAnnots(page: PDFPage, annots: Annot[], font: PDFFont) {
  for (const a of annots) {
    if (a.kind === 'text') {
      page.drawText(winAnsiSafe(a.text), {
        x: a.at[0], y: a.at[1], size: a.size, font, color: TEXT, lineHeight: a.size * 1.2, rotate: degrees(a.rot),
      });
    } else {
      const [x1, y1, x2, y2] = a.rect;
      const box = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
      if (a.kind === 'highlight') page.drawRectangle({ ...box, color: HIGHLIGHT, opacity: 0.4 });
      else page.drawRectangle({ ...box, borderColor: BOX, borderWidth: 1.5 });
    }
  }
}

let keySeq = 0;
export const newKey = () => `p${++keySeq}`;

export async function loadPdf(file: File): Promise<SourceFile> {
  return loadPdfBytes(file.name, new Uint8Array(await file.arrayBuffer()));
}

export async function loadPdfBytes(name: string, bytes: Uint8Array): Promise<SourceFile> {
  // pdf.js transfers (detaches) the buffer it is given, so pass a copy.
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  return { name, bytes, doc };
}

/** Builds a new PDF from the given page list (handles reorder, rotate, delete, merge, split). */
export async function buildPdf(files: SourceFile[], pages: PageRef[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const cache = new Map<number, PDFDocument>();
  let font: PDFFont | null = null;
  for (const p of pages) {
    let src = cache.get(p.file);
    if (!src) {
      src = await PDFDocument.load(files[p.file].bytes, { ignoreEncryption: true });
      cache.set(p.file, src);
    }
    const [copied] = await out.copyPages(src, [p.page]);
    const base = copied.getRotation().angle;
    copied.setRotation(degrees((((base + p.rotation) % 360) + 360) % 360));
    out.addPage(copied);
    if (p.annots.length) {
      font ??= await out.embedFont(StandardFonts.Helvetica);
      drawAnnots(copied, p.annots, font);
    }
  }
  return out.save();
}

/** Parses "1-3, 5, 8-10" (1-based, relative to current page order) into groups of indexes. */
export function parseRanges(input: string, pageCount: number): number[][] {
  const groups: number[][] = [];
  for (const part of input.split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!m) throw new Error(`Invalid range "${part}"`);
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b > pageCount || a > b) throw new Error(`Range "${part}" is outside 1-${pageCount}`);
    groups.push(Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
  }
  return groups;
}

export async function pageText(doc: PdfProxy, pageIndex: number): Promise<string> {
  const page = await doc.getPage(pageIndex + 1);
  const content = await page.getTextContent();
  return content.items.map((it) => ('str' in it ? it.str : '')).join(' ');
}
