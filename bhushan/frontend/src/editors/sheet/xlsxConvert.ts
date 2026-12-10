import * as XLSX from 'xlsx';

/**
 * Converts between XLSX (via SheetJS, in the browser) and Univer's workbook snapshot.
 * Carries values, formulas, merges and column widths. Cell styling is NOT converted yet -
 * this is the main known gap; see README "Known limitations".
 */

type CellOut = { v?: string | number | boolean; f?: string };

// Minimal structural types for the Univer snapshot (IWorkbookData) we produce/consume.
export interface SheetSnapshot {
  id: string;
  name: string;
  rowCount?: number;
  columnCount?: number;
  cellData?: Record<string, Record<string, { v?: unknown; f?: string | null; p?: unknown } | null>>;
  mergeData?: { startRow: number; startColumn: number; endRow: number; endColumn: number }[];
  columnData?: Record<string, { w?: number }>;
}

export interface WorkbookSnapshot {
  id: string;
  name: string;
  sheetOrder: string[];
  sheets: Record<string, SheetSnapshot>;
  [k: string]: unknown;
}

export function xlsxToWorkbook(buf: ArrayBuffer, name: string, locale: string): WorkbookSnapshot {
  const wb = XLSX.read(buf, { type: 'array', cellFormula: true, cellDates: false });
  const sheets: Record<string, SheetSnapshot> = {};
  const sheetOrder: string[] = [];

  wb.SheetNames.forEach((sheetName, idx) => {
    const ws = wb.Sheets[sheetName];
    const id = `sheet-${idx + 1}`;
    const ref = ws['!ref'];
    const range = ref ? XLSX.utils.decode_range(ref) : { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
    const cellData: Record<string, Record<string, CellOut>> = {};

    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
        if (!cell) continue;
        const out: CellOut = {};
        if (cell.f) out.f = `=${cell.f}`;
        if (cell.v !== undefined && cell.v !== null) {
          out.v = cell.v instanceof Date ? (cell.w ?? cell.v.toISOString()) : (cell.v as string | number | boolean);
        }
        if (out.v === undefined && !out.f) continue;
        (cellData[r] ??= {})[c] = out;
      }
    }

    const mergeData = (ws['!merges'] ?? []).map((m) => ({
      startRow: m.s.r, startColumn: m.s.c, endRow: m.e.r, endColumn: m.e.c,
    }));

    const columnData: Record<string, { w: number }> = {};
    (ws['!cols'] ?? []).forEach((col, i) => {
      if (col?.wpx) columnData[i] = { w: col.wpx };
      else if (col?.wch) columnData[i] = { w: Math.round(col.wch * 7 + 5) };
    });

    sheets[id] = {
      id,
      name: sheetName,
      cellData,
      mergeData,
      columnData,
      rowCount: Math.max(1000, range.e.r + 100),
      columnCount: Math.max(26, range.e.c + 10),
    };
    sheetOrder.push(id);
  });

  return { id: `wb-${Date.now()}`, name, appVersion: '', locale, styles: {}, sheetOrder, sheets };
}

function sheetToWorksheet(sheet: SheetSnapshot): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  let maxR = 0;
  let maxC = 0;
  for (const [rs, row] of Object.entries(sheet.cellData ?? {})) {
    for (const [cs, cell] of Object.entries(row ?? {})) {
      if (!cell) continue;
      const r = Number(rs);
      const c = Number(cs);
      const v = cell.v;
      const f = typeof cell.f === 'string' && cell.f ? cell.f.replace(/^=/, '') : undefined;
      if ((v === undefined || v === null || v === '') && !f) continue;
      let xc: XLSX.CellObject;
      if (typeof v === 'number') xc = { t: 'n', v };
      else if (typeof v === 'boolean') xc = { t: 'b', v };
      else xc = { t: 's', v: v === undefined || v === null ? '' : String(v) };
      if (f) xc.f = f;
      ws[XLSX.utils.encode_cell({ r, c })] = xc;
      maxR = Math.max(maxR, r);
      maxC = Math.max(maxC, c);
    }
  }
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
  if (sheet.mergeData?.length) {
    ws['!merges'] = sheet.mergeData.map((m) => ({ s: { r: m.startRow, c: m.startColumn }, e: { r: m.endRow, c: m.endColumn } }));
  }
  const cols: XLSX.ColInfo[] = [];
  for (const [i, col] of Object.entries(sheet.columnData ?? {})) {
    if (col?.w) cols[Number(i)] = { wpx: col.w };
  }
  if (cols.length) ws['!cols'] = cols;
  return ws;
}

export function workbookToXlsx(data: WorkbookSnapshot): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  for (const id of data.sheetOrder) {
    const sheet = data.sheets[id];
    if (!sheet) continue;
    XLSX.utils.book_append_sheet(wb, sheetToWorksheet(sheet), (sheet.name || id).slice(0, 31));
  }
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}

export function sheetToCsv(sheet: SheetSnapshot): string {
  return XLSX.utils.sheet_to_csv(sheetToWorksheet(sheet));
}

export function csvToWorkbook(text: string, name: string, locale: string): WorkbookSnapshot {
  const wb = XLSX.read(text, { type: 'string' });
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return xlsxToWorkbook(buf, name, locale);
}
