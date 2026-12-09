import { degrees, PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfProxy = pdfjs.PDFDocumentProxy;

export interface SourceFile {
  name: string;
  bytes: Uint8Array; // original bytes, kept for pdf-lib
  doc: PdfProxy; // pdf.js document, for rendering/search
}

/** One page in the working document: which source file/page it came from, plus extra rotation. */
export interface PageRef {
  key: string;
  file: number;
  page: number; // 0-based index in the source file
  rotation: number; // additional clockwise rotation: 0/90/180/270
}

let keySeq = 0;
export const newKey = () => `p${++keySeq}`;

export async function loadPdf(file: File): Promise<SourceFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // pdf.js transfers (detaches) the buffer it is given, so pass a copy.
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  return { name: file.name, bytes, doc };
}

/** Builds a new PDF from the given page list (handles reorder, rotate, delete, merge, split). */
export async function buildPdf(files: SourceFile[], pages: PageRef[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const cache = new Map<number, PDFDocument>();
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
