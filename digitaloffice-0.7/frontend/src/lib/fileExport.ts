import { generateHTML, generateJSON } from '@tiptap/react';
import { buildDocx, type JNode } from '../editors/writer/docxExport';
import { MARGINS, writerExtensions, type MarginKey } from '../editors/writer/extensions';
import { csvToWorkbook, sheetToCsv, workbookToXlsx, xlsxToWorkbook, type WorkbookSnapshot } from '../editors/sheet/xlsxConvert';
import { baseName, downloadBlob } from './files';
import type { DocType } from './fileStore';

/** Writer content as stored in My Files. `html` is used for imported .docx files that were never opened in Writer. */
export interface WriterContent {
  json?: JNode;
  html?: string;
  margin?: MarginKey;
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function writerJson(c: WriterContent): JNode {
  if (c.json) return c.json;
  return generateJSON(c.html ?? '<p></p>', writerExtensions) as JNode;
}

export type ExportFormat = 'xlsx' | 'csv' | 'docx' | 'html' | 'pdf';

export const formatsFor = (type: DocType): ExportFormat[] =>
  type === 'SHEET' ? ['xlsx', 'csv'] : type === 'WRITER' ? ['docx', 'html'] : ['pdf'];

export const formatLabel: Record<ExportFormat, string> = {
  xlsx: 'Excel (.xlsx)', csv: 'CSV (first sheet)', docx: 'Word (.docx)', html: 'Web page (.html)', pdf: 'PDF (.pdf)',
};

/** Downloads a saved file in the chosen format. Conversion happens in the browser. */
export async function downloadAs(title: string, type: DocType, data: unknown, format: ExportFormat) {
  const name = title || 'document';
  if (type === 'SHEET') {
    const wb = data as WorkbookSnapshot;
    if (format === 'csv') {
      const sheet = wb.sheets[wb.sheetOrder[0]];
      downloadBlob(new Blob([String.fromCharCode(0xfeff) + sheetToCsv(sheet)], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
    } else {
      downloadBlob(workbookToXlsx(wb), `${name}.xlsx`, XLSX_MIME);
    }
    return;
  }
  if (type === 'WRITER') {
    const c = data as WriterContent;
    const json = writerJson(c);
    if (format === 'html') {
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>${name}</title></head><body>${generateHTML(json as never, writerExtensions)}</body></html>`;
      downloadBlob(new Blob([html], { type: 'text/html' }), `${name}.html`);
    } else {
      downloadBlob(await buildDocx(json, MARGINS[c.margin ?? 'normal'].mm), `${name}.docx`, DOCX_MIME);
    }
    return;
  }
  downloadBlob(data as Uint8Array, `${name}.pdf`, 'application/pdf');
}

/** Converts an uploaded file into the stored format. Returns null for unsupported files. */
export async function importFile(file: File): Promise<{ title: string; type: DocType; data: unknown } | null> {
  const lower = file.name.toLowerCase();
  const title = baseName(file.name);
  if (lower.endsWith('.pdf')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') throw new Error(`${file.name} is not a valid PDF`);
    return { title, type: 'PDF', data: bytes };
  }
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.ods')) {
    return { title, type: 'SHEET', data: xlsxToWorkbook(await file.arrayBuffer(), title, 'enUS') };
  }
  if (lower.endsWith('.csv')) {
    return { title, type: 'SHEET', data: csvToWorkbook(await file.text(), title, 'enUS') };
  }
  if (lower.endsWith('.docx')) {
    const mammoth = (await import('mammoth')).default;
    const r = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    return { title, type: 'WRITER', data: { html: r.value, margin: 'normal' } satisfies WriterContent };
  }
  if (lower.endsWith('.txt') || lower.endsWith('.html') || lower.endsWith('.htm')) {
    const text = await file.text();
    const html = lower.endsWith('.txt')
      ? text.split(/\r?\n/).map((l) => `<p>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`).join('')
      : text;
    return { title, type: 'WRITER', data: { html, margin: 'normal' } satisfies WriterContent };
  }
  return null;
}
