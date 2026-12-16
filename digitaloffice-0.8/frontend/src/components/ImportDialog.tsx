import { useState } from 'react';
import * as XLSX from 'xlsx';
import { api, errorMessage } from '../lib/api';
import { exportSheets, type Row } from '../lib/exporting';
import { pickFile } from '../lib/files';
import { Alert, Button } from './ui';

/** One target field and the spreadsheet headings that map to it (compared case-insensitively, ignoring spaces/symbols). */
export interface ImportColumn {
  key: string;
  label: string;
  aliases: string[];
  required?: boolean;
  type?: 'text' | 'number' | 'boolean';
  example?: string | number;
}

interface ImportResult { created: number; updated: number; skipped: number; errors: { index: number; message: string }[] }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9%]/g, '');

function toValue(v: unknown, type: ImportColumn['type']): unknown {
  if (v === undefined || v === null || v === '') return null;
  if (type === 'number') {
    const n = Number(String(v).replace(/[₹,\s%]/g, ''));
    return Number.isFinite(n) ? n : NaN;
  }
  if (type === 'boolean') return /^(y|yes|true|1|service)$/i.test(String(v).trim());
  return String(v).trim();
}

/**
 * Upload an Excel/CSV, map columns by heading, preview, then POST {rows, updateExisting} to `endpoint`.
 * Rows are sent in batches of 500. Errors come back per row and can be downloaded as Excel.
 */
export function ImportDialog({ title, columns, endpoint, templateName, onClose, onDone, stockColumn }: {
  title: string;
  columns: ImportColumn[];
  endpoint: string;
  templateName: string;
  onClose: () => void;
  onDone: () => void;
  /** Key of the quantity column; enables "set stock of existing products to this quantity". */
  stockColumn?: string;
}) {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [updateExisting, setUpdateExisting] = useState(true);
  const [setStock, setSetStock] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<(ImportResult & { rowErrors: { row: number; message: string }[] }) | null>(null);

  const downloadTemplate = () => {
    exportSheets(templateName, [{ name: 'Data', rows: [Object.fromEntries(columns.map((c) => [c.label, c.example ?? '']))] as Row[] }]);
  };

  const choose = async () => {
    const [f] = await pickFile('.xlsx,.xls,.csv');
    if (!f) return;
    setError('');
    setResult(null);
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: true });
      if (!data.length) throw new Error('The first sheet has no data rows');
      const headings = Object.keys(data[0]);
      const m: Record<string, string | null> = {};
      for (const c of columns) {
        const wanted = [c.label, c.key, ...c.aliases].map(norm);
        m[c.key] = headings.find((h) => wanted.includes(norm(h))) ?? null;
      }
      setFileName(f.name);
      setRows(data);
      setMapping(m);
    } catch (e) {
      setError(`Could not read the file: ${errorMessage(e)}`);
    }
  };

  const missingRequired = columns.filter((c) => c.required && !mapping[c.key]);

  const runImport = async () => {
    if (!rows) return;
    setError('');
    const payload = rows.map((r) => Object.fromEntries(columns.map((c) => [c.key, mapping[c.key] ? toValue(r[mapping[c.key]!], c.type) : null])));
    const total: ImportResult = { created: 0, updated: 0, skipped: 0, errors: [] };
    const rowErrors: { row: number; message: string }[] = [];
    // local check for numbers that could not be parsed
    const bad = new Set<number>();
    payload.forEach((p, i) => {
      const nan = columns.find((c) => c.type === 'number' && Number.isNaN(p[c.key] as number));
      if (nan) {
        rowErrors.push({ row: i + 2, message: `${nan.label} is not a number` });
        bad.add(i);
      }
    });
    const clean = payload.map((p, i) => ({ p, i })).filter(({ i }) => !bad.has(i));
    try {
      for (let start = 0; start < clean.length; start += 500) {
        const batch = clean.slice(start, start + 500);
        setBusy(`Importing ${Math.min(start + 500, clean.length)} of ${clean.length}...`);
        const r = await api<ImportResult>(endpoint, {
          method: 'POST',
          body: { rows: batch.map((b) => b.p), updateExisting, setStock: updateExisting && setStock },
        });
        total.created += r.created;
        total.updated += r.updated;
        total.skipped += r.skipped;
        r.errors.forEach((e) => rowErrors.push({ row: batch[e.index].i + 2, message: e.message }));
      }
      rowErrors.sort((a, b) => a.row - b.row);
      setResult({ ...total, errors: [], rowErrors });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-4 shadow-xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">Upload an Excel (.xlsx) or CSV file. The first row must contain column headings.</p>
          </div>
          <Button variant="secondary" onClick={downloadTemplate}>Download template</Button>
        </div>
        {error && <div className="mt-4"><Alert>{error}</Alert></div>}

        {!result && (
          <>
            <div className="mt-4 flex items-center gap-3">
              <Button onClick={choose} disabled={!!busy}>{rows ? 'Choose another file' : 'Choose file'}</Button>
              {fileName && <span className="text-sm text-slate-600">{fileName} · {rows?.length} rows</span>}
            </div>

            {rows && (
              <>
                <h3 className="mt-6 text-sm font-semibold">Column matching</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {columns.map((c) => (
                    <label key={c.key} className="flex items-center justify-between gap-2 rounded border border-slate-200 px-3 py-1.5 text-sm">
                      <span>{c.label}{c.required && <span className="text-rose-500"> *</span>}</span>
                      <select className="max-w-44 rounded border border-slate-300 px-1 py-0.5 text-xs" value={mapping[c.key] ?? ''}
                        onChange={(e) => setMapping((m) => ({ ...m, [c.key]: e.target.value || null }))}>
                        <option value="">- not in file -</option>
                        {Object.keys(rows[0]).map((h) => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
                {missingRequired.length > 0 && (
                  <div className="mt-3"><Alert>Match these required columns: {missingRequired.map((c) => c.label).join(', ')}</Alert></div>
                )}

                <h3 className="mt-6 text-sm font-semibold">Preview (first 5 rows)</h3>
                <div className="mt-2 overflow-x-auto rounded border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50">
                      <tr>{columns.filter((c) => mapping[c.key]).map((c) => <th key={c.key} className="px-2 py-1 text-left">{c.label}</th>)}</tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 5).map((r, i) => (
                        <tr key={i} className="border-t border-slate-100">
                          {columns.filter((c) => mapping[c.key]).map((c) => <td key={c.key} className="px-2 py-1">{String(r[mapping[c.key]!] ?? '')}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h3 className="mt-6 text-sm font-semibold">Records that already exist</h3>
                <div className="mt-2 space-y-2">
                  <label className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${updateExisting ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
                    <input type="radio" name="existing" checked={updateExisting} onChange={() => setUpdateExisting(true)} className="mt-0.5" />
                    <span><b>Update them</b> with the values in this file (name, prices, GST %, HSN, unit, category...).
                      <span className="block text-xs text-slate-500">Matched by {stockColumn ? 'SKU, or by name when there is no SKU' : 'GSTIN, or by name'}.</span></span>
                  </label>
                  <label className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${!updateExisting ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
                    <input type="radio" name="existing" checked={!updateExisting} onChange={() => setUpdateExisting(false)} className="mt-0.5" />
                    <span><b>Skip them</b> and only add new records.</span>
                  </label>
                </div>
                {stockColumn && updateExisting && (
                  <label className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                    <input type="checkbox" checked={setStock} onChange={(e) => setSetStock(e.target.checked)} className="mt-0.5" />
                    <span>
                      Also <b>set the stock</b> of existing products to the quantity in the file.
                      <span className="block text-xs text-amber-800">
                        Recorded as a stock adjustment, so the history is kept. Leave unticked if the file's quantity is not today's physical stock.
                        {!mapping[stockColumn] && ' (Match the stock column above to use this.)'}
                      </span>
                    </span>
                  </label>
                )}
              </>
            )}
            {busy && <div className="mt-4"><Alert kind="info">{busy}</Alert></div>}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>Cancel</Button>
              <Button onClick={runImport} disabled={!rows || missingRequired.length > 0 || !!busy}>Import {rows ? `${rows.length} rows` : ''}</Button>
            </div>
          </>
        )}

        {result && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2 text-center sm:grid-cols-4 sm:gap-3">
              {[['Created', result.created, 'text-emerald-700'], ['Updated', result.updated, 'text-indigo-700'],
                ['Skipped (already exist)', result.skipped, 'text-slate-600'], ['Errors', result.rowErrors.length, 'text-rose-600']].map(([l, v, c]) => (
                <div key={l as string} className="rounded-lg border border-slate-200 p-3">
                  <div className={`text-2xl font-semibold ${c}`}>{v as number}</div>
                  <div className="text-xs text-slate-500">{l as string}</div>
                </div>
              ))}
            </div>
            {result.rowErrors.length > 0 && (
              <>
                <div className="mt-4 max-h-60 overflow-y-auto rounded border border-rose-200">
                  <table className="w-full text-sm">
                    <thead className="bg-rose-50"><tr><th className="px-3 py-1 text-left">Row</th><th className="px-3 py-1 text-left">Problem</th></tr></thead>
                    <tbody>
                      {result.rowErrors.map((e, i) => (
                        <tr key={i} className="border-t border-rose-100"><td className="px-3 py-1">{e.row}</td><td className="px-3 py-1">{e.message}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Button variant="secondary" className="mt-2"
                  onClick={() => exportSheets('import-errors', [{ name: 'Errors', rows: result.rowErrors.map((e) => ({ 'Row in file': e.row, Problem: e.message })) }])}>
                  Download error list
                </Button>
              </>
            )}
            <div className="mt-6 flex justify-end"><Button onClick={onClose}>Done</Button></div>
          </>
        )}
      </div>
    </div>
  );
}
