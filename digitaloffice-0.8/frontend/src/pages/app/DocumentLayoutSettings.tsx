import { useEffect, useState, type ReactNode } from 'react';
import { TaxDocumentPrint } from '../../components/TaxDocumentPrint';
import { Alert, Button, Card, Field, inputCls } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBusiness } from '../../lib/business';
import { DEFAULT_DOC_SETTINGS, docSettingsOf, type DocSettings } from '../../lib/docSettings';
import { pickFile } from '../../lib/files';
import type { Business, InvoiceItem } from '../../lib/types';

const MAX_LOGO_BYTES = 300 * 1024;

const SAMPLE_ITEMS: InvoiceItem[] = [
  { lineNo: 1, description: 'LED Bulb 9W', hsnSac: '8539', quantity: 20, unit: 'NOS', unitPrice: 120, discount: 0,
    discountPercent: 0, taxableValue: 2400, taxRate: 12, lineTotal: 2688 },
  { lineNo: 2, description: 'Ceiling Fan 1200mm', hsnSac: '8414', quantity: 2, unit: 'NOS', unitPrice: 1850, discount: 185,
    discountPercent: 5, taxableValue: 3515, taxRate: 18, lineTotal: 4147.7 },
];

/** Reads an image and scales it down so the stored logo stays small (max 600 px wide). */
async function loadLogo(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Please choose a PNG, JPG or WebP image');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not read this image'));
      i.src = url;
    });
    const scale = Math.min(1, 600 / img.naturalWidth, 300 / img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'; // keep transparency for PNG/WebP
    const data = canvas.toDataURL(type, 0.9);
    if (Math.ceil((data.length - data.indexOf(',') - 1) * 0.75) > MAX_LOGO_BYTES) {
      throw new Error('Logo is too large even after resizing. Please use a simpler image under 300 KB.');
    }
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Business Profile -> Document layout: logo, header, footer and alignment for invoices, quotations and bills. */
export function DocumentLayoutSettings() {
  const { business, refresh, isManager } = useBusiness();
  const [s, setS] = useState<DocSettings>(DEFAULT_DOC_SETTINGS);
  const [logo, setLogo] = useState<string>('');
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setS(docSettingsOf(business));
    setLogo(business?.logoDataUrl ?? '');
  }, [business]);

  if (!business) return null;
  const set = <K extends keyof DocSettings>(k: K, v: DocSettings[K]) => setS((x) => ({ ...x, [k]: v }));

  const chooseLogo = async () => {
    const [f] = await pickFile('image/png,image/jpeg,image/webp');
    if (!f) return;
    try {
      setLogo(await loadLogo(f));
      setMsg(null);
    } catch (e) {
      setMsg({ kind: 'error', text: errorMessage(e) });
    }
  };

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api<Business>(`/businesses/${business.id}/document-settings`, {
        method: 'PUT', body: { logoDataUrl: logo || null, settings: JSON.stringify(s) },
      });
      await refresh();
      setMsg({ kind: 'success', text: 'Document layout saved. All invoices, quotations and bills now use it.' });
    } catch (e) {
      setMsg({ kind: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const previewBusiness: Business = { ...business, logoDataUrl: logo || undefined };

  return (
    <div id="layout" className="mt-10 scroll-mt-6">
      <h2 className="text-xl font-semibold text-slate-900">Document layout</h2>
      <p className="mt-1 text-sm text-slate-500">Logo, header, footer and alignment for tax invoices, credit notes, quotations and purchase bills.</p>
      {msg && <div className="mt-4"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
      {!isManager && <div className="mt-4"><Alert kind="info">Only an owner or admin can change the document layout.</Alert></div>}

      <div className="mt-4 grid min-w-0 gap-6 2xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card title="Logo">
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="grid h-20 w-32 place-items-center rounded-lg border border-dashed border-slate-300 bg-slate-50">
                {logo ? <img src={logo} alt="Logo" className="max-h-16 max-w-28 object-contain" /> : <span className="text-xs text-slate-400">No logo</span>}
              </div>
              <div className="flex flex-col gap-2">
                <Button variant="secondary" onClick={chooseLogo} disabled={!isManager}>{logo ? 'Change logo' : 'Upload logo'}</Button>
                {logo && <Button variant="ghost" onClick={() => setLogo('')} disabled={!isManager}>Remove</Button>}
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">PNG, JPG or WebP. A wide logo with a transparent background looks best.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Logo position">
                <Segmented value={s.logoPosition} onChange={(v) => set('logoPosition', v)}
                  options={[['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['none', 'Hide']]} />
              </Field>
              <Field label="Logo size">
                <Segmented value={s.logoSize} onChange={(v) => set('logoSize', v)} options={[['small', 'S'], ['medium', 'M'], ['large', 'L']]} />
              </Field>
            </div>
          </Card>

          <Card title="Header">
            <div className="space-y-3">
              <Field label="Company details alignment" hint="When the logo is centred, the header is centred too.">
                <Segmented value={s.headerAlign} onChange={(v) => set('headerAlign', v)}
                  options={[['left', 'Left'], ['center', 'Centre'], ['right', 'Right']]} />
              </Field>
              <Field label="Tagline (optional)">
                <input className={inputCls} value={s.headerNote} maxLength={120} placeholder="e.g. Authorised dealer of Havells & Polycab"
                  onChange={(e) => set('headerNote', e.target.value)} />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Toggle label="Show GSTIN" checked={s.showGstin} onChange={(v) => set('showGstin', v)} />
                <Toggle label="Show phone / email" checked={s.showContact} onChange={(v) => set('showContact', v)} />
              </div>
            </div>
          </Card>

          <Card title="Style">
            <div className="space-y-3">
              <Field label="Accent colour">
                <div className="flex items-center gap-2">
                  <input type="color" className="h-9 w-12 rounded border border-slate-300" value={s.accentColor} onChange={(e) => set('accentColor', e.target.value)} />
                  {['#4f46e5', '#0f766e', '#b91c1c', '#1e293b', '#c2410c'].map((c) => (
                    <button key={c} type="button" title={c} onClick={() => set('accentColor', c)}
                      className={`h-7 w-7 rounded-full ring-offset-2 ${s.accentColor === c ? 'ring-2 ring-slate-400' : ''}`} style={{ background: c }} />
                  ))}
                </div>
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Text size">
                  <Segmented value={s.fontSize} onChange={(v) => set('fontSize', v)} options={[['small', 'S'], ['normal', 'M'], ['large', 'L']]} />
                </Field>
                <Field label="Paper">
                  <Segmented value={s.paperSize} onChange={(v) => set('paperSize', v)} options={[['A4', 'A4'], ['Letter', 'Letter']]} />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Toggle label="Show HSN/SAC column" checked={s.showHsn} onChange={(v) => set('showHsn', v)} />
                <Toggle label="Amount in words" checked={s.showAmountInWords} onChange={(v) => set('showAmountInWords', v)} />
              </div>
            </div>
          </Card>

          <Card title="Print management">
            <p className="mb-3 text-sm text-slate-600">
              Choose the default format used for POS receipts and regular invoices across this business.
            </p>
            <Field label="Printer format">
              <Segmented value={s.printFormat} onChange={(v) => set('printFormat', v)}
                options={[['A4', 'A4 · Full-page'], ['THERMAL', 'Thermal · Receipt']]} />
            </Field>
            <p className="mt-2 text-xs text-slate-500">
              A4 prints a full-page invoice. Thermal uses a narrow receipt layout for 80 mm thermal receipt printers.
            </p>
          </Card>

          <Card title="Footer">
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Toggle label="Show bank details" checked={s.showBankDetails} onChange={(v) => set('showBankDetails', v)} />
                <Toggle label="Signature block" checked={s.showSignature} onChange={(v) => set('showSignature', v)} />
              </div>
              {s.showSignature && (
                <Field label="Signature heading" hint={`Leave empty for "For ${business.legalName || business.name}"`}>
                  <input className={inputCls} value={s.signatureLabel} maxLength={100} onChange={(e) => set('signatureLabel', e.target.value)} />
                </Field>
              )}
              <Field label="Terms & conditions">
                <textarea className={inputCls} rows={4} maxLength={1500} value={s.terms}
                  placeholder={'1. Goods once sold will not be taken back.\n2. Interest @18% p.a. on payments after the due date.\n3. Subject to Mumbai jurisdiction.'}
                  onChange={(e) => set('terms', e.target.value)} />
              </Field>
              <Field label="Bottom note">
                <input className={inputCls} value={s.footerNote} maxLength={150} onChange={(e) => set('footerNote', e.target.value)} />
              </Field>
            </div>
          </Card>

          <div className="flex justify-between gap-2">
            <Button variant="ghost" onClick={() => setS(DEFAULT_DOC_SETTINGS)} disabled={!isManager}>Reset to default</Button>
            <Button onClick={save} disabled={busy || !isManager}>{busy ? 'Saving...' : 'Save layout'}</Button>
          </div>
        </div>

        <div className="min-w-0">
          <div className="2xl:sticky 2xl:top-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Live preview (sample data)</div>
            <div className="overflow-x-auto rounded-xl bg-slate-200 p-2 sm:p-4">
              <div>
                <TaxDocumentPrint
                  preview
                  business={previewBusiness}
                  settings={s}
                  title="Tax Invoice"
                  number={`${business.invoicePrefix || 'INV'}/26-27/0001`}
                  date={new Date().toISOString().slice(0, 10)}
                  extraDates={[['Due date', new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)]]}
                  partyLabel="Bill to"
                  partyName="Sharma Electronics"
                  partyAddress="21 Linking Road, Bandra West, Mumbai 400050"
                  partyGstin="27ABCDE1234F1Z5"
                  placeOfSupply={business.stateCode || '27'}
                  intra
                  items={SAMPLE_ITEMS}
                  totals={{ subtotal: 6100, discount: 185, taxable: 5915, cgst: 460.35, sgst: 460.35, igst: 0, roundOff: 0.3, grand: 6836 }}
                  notes="Thank you for your business."
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="flex rounded-md border border-slate-300 bg-white p-0.5">
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={`flex-1 rounded px-2 py-1 text-xs font-medium ${value === v ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
