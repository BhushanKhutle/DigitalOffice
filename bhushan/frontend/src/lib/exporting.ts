import * as XLSX from 'xlsx';
import { downloadBlob } from './files';

export type Row = Record<string, string | number | boolean | null | undefined>;

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const UTF8_BOM = String.fromCharCode(0xfeff); // lets Excel open UTF-8 CSV (e.g. the rupee sign) correctly

/** Builds an .xlsx in the browser with one sheet per entry and downloads it. */
export function exportSheets(filename: string, sheets: { name: string; rows: Row[] }[]) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.json_to_sheet(s.rows.length ? s.rows : [{ '': 'No data' }]);
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  downloadBlob(out, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`, XLSX_MIME);
}

export function exportCsv(filename: string, rows: Row[]) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = UTF8_BOM + XLSX.utils.sheet_to_csv(ws);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename.endsWith('.csv') ? filename : `${filename}.csv`);
}
