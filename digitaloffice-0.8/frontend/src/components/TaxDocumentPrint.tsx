import type { CSSProperties, ReactNode } from 'react';
import { amountInWords, docSettingsOf, type DocSettings } from '../lib/docSettings';
import { displayDate } from '../lib/format';
import { stateName } from '../lib/states';
import type { Business, InvoiceItem } from '../lib/types';
import { discountLabel } from './LineItemsEditor';

/** 2-decimal Indian formatting, always with paise (4,989.60 - never 4,989.6). */
const money = (v: number | string | null | undefined) =>
  Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyFmt = (v: number | string | null | undefined) =>
  Number(v ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

const LOGO_H = { small: 44, medium: 64, large: 88 } as const;
const FONT = { small: 11, normal: 12.5, large: 14 } as const;

export interface PrintTotals {
  subtotal?: number;
  discount?: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  grand: number;
}

/**
 * Printable A4 / Letter layout shared by tax invoices, credit notes, quotations and purchase bills.
 * Layout options come from Business Profile -> Document layout (pass `settings` to preview unsaved changes).
 */
export function TaxDocumentPrint({ business, settings, title, number, date, extraDates, partyLabel, partyName,
  partyAddress, partyGstin, placeOfSupply, intra, items, totals, notes, watermark, status, children, preview = false }: {
  business: Business | null;
  settings?: DocSettings;
  /** true = on-screen preview only (not picked up by window.print()) */
  preview?: boolean;
  title: string;
  number: string;
  date: string;
  extraDates?: [string, string | undefined][];
  partyLabel: string;
  partyName: string;
  partyAddress?: string;
  partyGstin?: string;
  placeOfSupply?: string;
  intra: boolean;
  items: InvoiceItem[];
  totals: PrintTotals;
  notes?: string;
  watermark?: string;
  /** e.g. "CANCELLED" shown as a red stamp under the title */
  status?: string;
  children?: ReactNode;
}) {
  const s = settings ?? docSettingsOf(business);
  const accent = s.accentColor || '#4f46e5';
  const hasDiscount = items.some((i) => Number(i.discount ?? 0) > 0);
  const showLogo = s.logoPosition !== 'none' && !!business?.logoDataUrl;
  const centered = s.logoPosition === 'center';
  const align = centered ? 'center' : s.headerAlign;
  const address = [business?.addressLine1, business?.addressLine2, [business?.city, business?.pincode].filter(Boolean).join(' - ')]
    .filter(Boolean).join(', ');

  const logo = showLogo && (
    <img src={business!.logoDataUrl} alt="" className="block object-contain" style={{ height: LOGO_H[s.logoSize], maxWidth: 200 }} />
  );

  const company = (
    <div style={{ textAlign: align }} className="min-w-0">
      <div className="text-[1.45em] font-bold leading-tight text-slate-900">{business?.legalName || business?.name}</div>
      {s.headerNote && <div className="mt-0.5 text-[0.92em] italic text-slate-500">{s.headerNote}</div>}
      {address && <div className="mt-1 text-slate-600">{address}</div>}
      {business?.stateCode && <div className="text-slate-600">{stateName(business.stateCode)} (State code {business.stateCode})</div>}
      {s.showGstin && business?.gstin && <div className="mt-0.5 font-semibold text-slate-800">GSTIN: {business.gstin}</div>}
      {s.showContact && (business?.phone || business?.email) && (
        <div className="text-slate-600">{[business?.phone && `Ph: ${business.phone}`, business?.email].filter(Boolean).join('  |  ')}</div>
      )}
    </div>
  );

  // Header: logo corner + company details, document title block on the opposite side.
  const docBlock = (
    <div className={centered ? 'text-center' : s.logoPosition === 'right' ? 'text-left' : 'text-right'}>
      <div className="text-[1.35em] font-bold uppercase tracking-wider" style={{ color: accent }}>{title}</div>
      {status && <div className="mt-1 inline-block rounded border-2 border-rose-600 px-2 text-[0.85em] font-bold uppercase text-rose-600">{status}</div>}
    </div>
  );

  const pageStyle: CSSProperties = s.printFormat === 'THERMAL'
    ? { fontSize: 10, width: '80mm', maxWidth: '80mm', padding: '3mm' }
    : { fontSize: FONT[s.fontSize], maxWidth: s.paperSize === 'Letter' ? '216mm' : '210mm' };

  return (
    <>
    {!preview && <style>{`
      @media print {
        .thermal-print-area {
          width: 80mm !important;
          max-width: 80mm !important;
          min-width: 0 !important;
          margin: 0 !important;
          padding: 3mm !important;
          box-shadow: none !important;
          border: 0 !important;
          font-size: 9pt !important;
          line-height: 1.25 !important;
        }
        .thermal-print-area .thermal-hide { display: none !important; }
        .thermal-print-area header { display: block !important; padding: 2mm 0 !important; text-align: center !important; }
        .thermal-print-area header > div, .thermal-print-area header > div > div { text-align: center !important; }
        .thermal-print-area table { width: 100% !important; font-size: 8pt !important; }
        .thermal-print-area th, .thermal-print-area td { padding: 1.2mm 0.5mm !important; }
        .thermal-print-area section { gap: 2mm !important; }
        .thermal-print-area footer { margin-top: 3mm !important; gap: 2mm !important; }
        ${s.printFormat === 'THERMAL' ? '@page { size: 80mm auto; margin: 2mm; }' : ''}
      }
      @media print {
        .a4-print-area { width: auto !important; max-width: 210mm !important; }
      }
    `}</style>}
    <article className={`doc-print-sheet ${preview ? '' : 'print-area '} ${s.printFormat === 'THERMAL' ? 'thermal-print-area' : s.paperSize === 'Letter' ? 'letter-print-area' : 'a4-print-area'} relative mx-auto bg-white p-[12mm] text-slate-800 shadow-sm ring-1 ring-slate-200 print:shadow-none print:ring-0`} style={pageStyle}>
      {watermark && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
          <span className="text-[6em] font-bold uppercase tracking-widest text-slate-100" style={{ transform: 'rotate(-30deg)' }}>{watermark}</span>
        </div>
      )}

      <div className="relative">
        {/* ---------- Header ---------- */}
        <div className="h-1.5 rounded-full" style={{ background: accent }} />
        {centered ? (
          <header className="flex flex-col items-center gap-3 py-5">
            {logo}
            {company}
            {docBlock}
          </header>
        ) : (
          <header className={`flex items-start justify-between gap-6 py-5 ${s.logoPosition === 'right' ? 'flex-row-reverse' : ''}`}>
            <div className={`flex min-w-0 items-start gap-4 ${s.logoPosition === 'right' ? 'flex-row-reverse' : ''}`}>
              {logo && <div className="shrink-0">{logo}</div>}
              {company}
            </div>
            <div className="shrink-0">{docBlock}</div>
          </header>
        )}

        {/* ---------- Document meta + parties ---------- */}
        <section className="doc-print-meta grid grid-cols-2 border-y border-slate-300">
          <div className="border-r border-slate-300 p-3">
            <div className="mb-1 text-[0.78em] font-semibold uppercase tracking-wider text-slate-500">{partyLabel}</div>
            <div className="font-semibold text-slate-900">{partyName}</div>
            {partyAddress && <div className="whitespace-pre-line text-slate-600">{partyAddress}</div>}
            {partyGstin && <div className="mt-0.5"><span className="text-slate-500">GSTIN:</span> <span className="font-medium">{partyGstin}</span></div>}
          </div>
          <div className="p-3">
            <table className="w-full">
              <tbody>
                <MetaRow label={`${title.split(' ').pop()} No.`} value={<span className="font-semibold">{number}</span>} />
                <MetaRow label="Date" value={displayDate(date)} />
                {extraDates?.filter(([, v]) => v).map(([k, v]) => <MetaRow key={k} label={k} value={displayDate(v)} />)}
                {placeOfSupply && <MetaRow label="Place of supply" value={`${stateName(placeOfSupply)} (${placeOfSupply})`} />}
                <MetaRow label="Tax type" value={intra ? 'CGST + SGST (intra-state)' : 'IGST (inter-state)'} />
              </tbody>
            </table>
          </div>
        </section>

        {/* ---------- Items ---------- */}
        <table className="doc-print-items mt-4 w-full border-collapse">
          <thead>
            <tr className="text-[0.82em] uppercase tracking-wide text-white" style={{ background: accent }}>
              <Th className="w-8 text-center">#</Th>
              <Th className="text-left">Description</Th>
              {s.showHsn && <Th className="w-20 text-left">HSN/SAC</Th>}
              <Th className="w-20 text-right">Qty</Th>
              <Th className="w-24 text-right">Rate</Th>
              {hasDiscount && <Th className="w-16 text-right">Disc.</Th>}
              <Th className="w-24 text-right">Taxable</Th>
              <Th className="w-14 text-right">GST</Th>
              <Th className="w-28 text-right">Amount</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((i, idx) => (
              <tr key={i.id ?? idx} className="border-b border-slate-200 align-top even:bg-slate-50/60 print:even:bg-transparent">
                <Td className="text-center text-slate-500">{i.lineNo ?? idx + 1}</Td>
                <Td className="text-left font-medium text-slate-900">{i.description}</Td>
                {s.showHsn && <Td className="text-left text-slate-600">{i.hsnSac || '-'}</Td>}
                <Td className="text-right tabular-nums">{qtyFmt(i.quantity)} <span className="text-[0.85em] text-slate-500">{i.unit}</span></Td>
                <Td className="text-right tabular-nums">{money(i.unitPrice)}</Td>
                {hasDiscount && <Td className="text-right tabular-nums">{discountLabel(i)}</Td>}
                <Td className="text-right tabular-nums">{money(i.taxableValue)}</Td>
                <Td className="text-right tabular-nums">{Number(i.taxRate)}%</Td>
                <Td className="text-right font-medium tabular-nums">{money(i.lineTotal)}</Td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ---------- Totals ---------- */}
        <section className="doc-print-totals mt-4 grid grid-cols-[1fr_auto] gap-8">
          <div className="min-w-0 space-y-3">
            {s.showAmountInWords && (
              <div>
                <div className="text-[0.78em] font-semibold uppercase tracking-wider text-slate-500">Amount in words</div>
                <div className="font-medium text-slate-800">{amountInWords(totals.grand)}</div>
              </div>
            )}
            {notes && (
              <div>
                <div className="text-[0.78em] font-semibold uppercase tracking-wider text-slate-500">Notes</div>
                <p className="whitespace-pre-line text-slate-600">{notes}</p>
              </div>
            )}
          </div>
          <table className="w-72 self-start">
            <tbody>
              {totals.subtotal != null && hasDiscount && <TotalRow label="Gross amount" value={totals.subtotal} />}
              {totals.discount != null && totals.discount > 0 && <TotalRow label="Less: discount" value={-totals.discount} />}
              <TotalRow label="Taxable value" value={totals.taxable} />
              {intra ? (
                <>
                  <TotalRow label="CGST" value={totals.cgst} />
                  <TotalRow label="SGST" value={totals.sgst} />
                </>
              ) : <TotalRow label="IGST" value={totals.igst} />}
              {Number(totals.roundOff) !== 0 && <TotalRow label="Round off" value={totals.roundOff} />}
              <tr className="text-[1.15em] font-bold text-white" style={{ background: accent }}>
                <td className="px-3 py-2">Total</td>
                <td className="px-3 py-2 text-right tabular-nums">₹{money(totals.grand)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        {children}

        {/* ---------- Footer ---------- */}
        <footer className="doc-print-footer mt-6 grid grid-cols-2 gap-8 border-t border-slate-300 pt-4">
          <div className="space-y-3 text-[0.9em]">
            {s.showBankDetails && business?.bankDetails && (
              <div>
                <div className="text-[0.85em] font-semibold uppercase tracking-wider text-slate-500">Bank details</div>
                <p className="whitespace-pre-line text-slate-700">{business.bankDetails}</p>
              </div>
            )}
            {s.terms && (
              <div>
                <div className="text-[0.85em] font-semibold uppercase tracking-wider text-slate-500">Terms &amp; conditions</div>
                <p className="whitespace-pre-line text-slate-600">{s.terms}</p>
              </div>
            )}
          </div>
          {s.showSignature && (
            <div className="flex flex-col items-end justify-between text-right">
              <div className="font-medium text-slate-700">{s.signatureLabel || `For ${business?.legalName || business?.name || ''}`}</div>
              <div className="mt-14 w-48 border-t border-slate-400 pt-1 text-center text-[0.85em] text-slate-500">Authorised signatory</div>
            </div>
          )}
        </footer>
        {s.footerNote && <div className="mt-4 text-center text-[0.8em] text-slate-400">{s.footerNote}</div>}
      </div>
    </article>
    </>
  );
}

function Th({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return <th className={`px-2 py-2 font-semibold ${className}`}>{children}</th>;
}

function Td({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return <td className={`px-2 py-2 leading-snug ${className}`}>{children}</td>;
}

function MetaRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <tr>
      <td className="whitespace-nowrap py-0.5 pr-3 align-top text-slate-500">{label}</td>
      <td className="py-0.5 text-right align-top text-slate-800">{value}</td>
    </tr>
  );
}

function TotalRow({ label, value }: { label: string; value: number }) {
  return (
    <tr className="border-b border-slate-200">
      <td className="px-3 py-1.5 text-slate-600">{label}</td>
      <td className="px-3 py-1.5 text-right tabular-nums text-slate-800">{Number(value) < 0 ? '- ' : ''}₹{money(Math.abs(Number(value)))}</td>
    </tr>
  );
}
