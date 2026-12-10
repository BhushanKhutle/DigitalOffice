import type { ReactNode } from 'react';
import { displayDate, inr, num } from '../lib/format';
import { stateName } from '../lib/states';
import type { Business, InvoiceItem } from '../lib/types';
import { discountLabel } from './LineItemsEditor';

/** Printable A4 layout for GST documents (quotation; reusable for other documents). */
export function TaxDocumentPrint({ business, title, number, date, extraDates, partyLabel, partyName, partyAddress,
  partyGstin, placeOfSupply, intra, items, totals, notes, footer, watermark }: {
  business: Business | null;
  title: string;
  number: string;
  date: string;
  extraDates?: [string, string | undefined][];
  partyLabel: string;
  partyName: string;
  partyAddress?: string;
  partyGstin?: string;
  placeOfSupply: string;
  intra: boolean;
  items: InvoiceItem[];
  totals: { taxable: number; cgst: number; sgst: number; igst: number; roundOff: number; grand: number };
  notes?: string;
  footer?: ReactNode;
  watermark?: string;
}) {
  const line = (label: string, v: number) => (
    <div className="flex justify-between text-slate-600"><dt>{label}</dt><dd>{inr(v)}</dd></div>
  );
  return (
    <article className="print-area relative rounded-xl border border-slate-200 bg-white p-8 text-sm shadow-sm">
      {watermark && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-6xl font-bold uppercase tracking-widest text-slate-100">
          {watermark}
        </div>
      )}
      <div className="relative">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-lg font-bold">{business?.legalName || business?.name}</h1>
            <div className="text-slate-600">
              {[business?.addressLine1, business?.addressLine2, business?.city, business?.pincode].filter(Boolean).join(', ')}
            </div>
            <div className="text-slate-600">{stateName(business?.stateCode)} ({business?.stateCode})</div>
            {business?.gstin && <div className="font-medium">GSTIN: {business.gstin}</div>}
            {business?.phone && <div className="text-slate-600">Ph: {business.phone}</div>}
          </div>
          <div className="text-right">
            <div className="text-base font-bold uppercase tracking-wide text-indigo-700">{title}</div>
            <div className="mt-1 font-medium">{number}</div>
            <div className="text-slate-600">Date: {displayDate(date)}</div>
            {extraDates?.filter(([, v]) => v).map(([k, v]) => <div key={k} className="text-slate-600">{k}: {displayDate(v)}</div>)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-b border-slate-200 py-4">
          <div>
            <div className="text-xs font-semibold uppercase text-slate-500">{partyLabel}</div>
            <div className="font-medium">{partyName}</div>
            {partyAddress && <div className="whitespace-pre-line text-slate-600">{partyAddress}</div>}
            {partyGstin && <div>GSTIN: {partyGstin}</div>}
          </div>
          <div className="text-right">
            <div className="text-xs font-semibold uppercase text-slate-500">Place of supply</div>
            <div>{stateName(placeOfSupply)} ({placeOfSupply})</div>
          </div>
        </div>

        <table className="mt-4 w-full text-xs">
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th className="py-1">#</th><th>Description</th><th>HSN/SAC</th><th className="text-right">Qty</th>
              <th className="text-right">Rate</th><th className="text-right">Disc.</th><th className="text-right">Taxable</th>
              <th className="text-right">GST</th><th className="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i, idx) => (
              <tr key={i.id ?? idx} className="border-b border-slate-100 align-top">
                <td className="py-1">{i.lineNo ?? idx + 1}</td>
                <td>{i.description}</td>
                <td>{i.hsnSac}</td>
                <td className="text-right">{num(i.quantity, 3)} {i.unit}</td>
                <td className="text-right">{num(i.unitPrice)}</td>
                <td className="text-right">{discountLabel(i)}</td>
                <td className="text-right">{num(i.taxableValue)}</td>
                <td className="text-right">{Number(i.taxRate)}%</td>
                <td className="text-right">{num(i.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-between gap-6">
          <div className="max-w-xs text-xs text-slate-600">
            {notes && <p className="whitespace-pre-line">{notes}</p>}
            {business?.bankDetails && (
              <div className="mt-3">
                <div className="font-semibold text-slate-700">Bank details</div>
                <p className="whitespace-pre-line">{business.bankDetails}</p>
              </div>
            )}
          </div>
          <dl className="w-64 space-y-1">
            {line('Taxable value', totals.taxable)}
            {intra ? <>{line('CGST', totals.cgst)}{line('SGST', totals.sgst)}</> : line('IGST', totals.igst)}
            {Number(totals.roundOff) !== 0 && line('Round off', totals.roundOff)}
            <div className="flex justify-between border-t border-slate-300 pt-1 text-base font-bold">
              <dt>Total</dt><dd>{inr(totals.grand)}</dd>
            </div>
          </dl>
        </div>
        {footer ?? <div className="mt-10 text-right text-xs text-slate-500">For {business?.name}<br /><br /><br />Authorised signatory</div>}
      </div>
    </article>
  );
}
