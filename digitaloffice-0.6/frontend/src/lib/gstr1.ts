import { stateName } from './states';
import type { Row } from './exporting';

/**
 * Builds GSTR-1 worksheets from invoice lines (backend /reports/gstr1).
 * Column names follow the GST offline utility's Excel template so a CA can copy-paste.
 *
 *  b2b   - tax invoices to registered customers (customer GSTIN present), one row per invoice + rate
 *  b2cl  - inter-state invoices to unregistered customers with invoice value above the B2CL limit
 *  b2cs  - all other unregistered sales, summarised by place of supply + rate
 *  cdnr  - credit notes to registered customers
 *  cdnur - credit notes to unregistered customers (shown for completeness; check B2CL/B2CS rules with your CA)
 *  hsn   - HSN-wise summary (credit notes subtracted)
 *  docs  - document number ranges issued
 *
 * Verify with your CA before filing: the B2CL limit, e-commerce, exports/SEZ, reverse charge, cess and
 * amendments are not handled.
 */
export const B2CL_LIMIT = 100000; // inter-state B2C invoices above this value go to B2CL (verify current limit)

export interface Gstr1Line {
  invoiceId: number;
  number: string;
  type: 'TAX_INVOICE' | 'CREDIT_NOTE';
  date: string;
  customerName: string;
  customerGstin: string;
  pos: string;
  supplyType: 'INTRA' | 'INTER';
  invoiceValue: number;
  originalNumber?: string;
  originalDate?: string;
  hsnSac?: string;
  description?: string;
  unit?: string;
  quantity: number;
  rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface Gstr1Data {
  from: string;
  to: string;
  business: { name: string; gstin?: string; stateCode?: string };
  lines: Gstr1Line[];
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const n = (v: unknown) => Number(v ?? 0);
const posLabel = (code: string) => `${code}-${stateName(code)}`;
const gstDate = (iso: string) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1];
  return `${d}-${mon}-${y}`;
};

/** Groups lines of one document by GST rate. */
function byInvoiceAndRate(lines: Gstr1Line[]) {
  const m = new Map<string, { first: Gstr1Line; rate: number; taxable: number; cgst: number; sgst: number; igst: number }>();
  for (const l of lines) {
    const k = `${l.invoiceId}|${n(l.rate)}`;
    const cur = m.get(k) ?? { first: l, rate: n(l.rate), taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    cur.taxable += n(l.taxable);
    cur.cgst += n(l.cgst);
    cur.sgst += n(l.sgst);
    cur.igst += n(l.igst);
    m.set(k, cur);
  }
  return [...m.values()];
}

export function buildGstr1(data: Gstr1Data) {
  const inv = data.lines.filter((l) => l.type === 'TAX_INVOICE');
  const cn = data.lines.filter((l) => l.type === 'CREDIT_NOTE');
  const registered = (l: Gstr1Line) => Boolean(l.customerGstin?.trim());

  const b2b: Row[] = byInvoiceAndRate(inv.filter(registered)).map((g) => ({
    'GSTIN/UIN of Recipient': g.first.customerGstin,
    'Receiver Name': g.first.customerName,
    'Invoice Number': g.first.number,
    'Invoice date': gstDate(g.first.date),
    'Invoice Value': r2(n(g.first.invoiceValue)),
    'Place Of Supply': posLabel(g.first.pos),
    'Reverse Charge': 'N',
    'Applicable % of Tax Rate': '',
    'Invoice Type': 'Regular B2B',
    'E-Commerce GSTIN': '',
    Rate: g.rate,
    'Taxable Value': r2(g.taxable),
    'Cess Amount': 0,
  }));

  const unreg = inv.filter((l) => !registered(l));
  const isB2cl = (l: Gstr1Line) => l.supplyType === 'INTER' && n(l.invoiceValue) > B2CL_LIMIT;

  const b2cl: Row[] = byInvoiceAndRate(unreg.filter(isB2cl)).map((g) => ({
    'Invoice Number': g.first.number,
    'Invoice date': gstDate(g.first.date),
    'Invoice Value': r2(n(g.first.invoiceValue)),
    'Place Of Supply': posLabel(g.first.pos),
    'Applicable % of Tax Rate': '',
    Rate: g.rate,
    'Taxable Value': r2(g.taxable),
    'Cess Amount': 0,
    'E-Commerce GSTIN': '',
  }));

  const b2csMap = new Map<string, { pos: string; supply: string; rate: number; taxable: number }>();
  for (const l of unreg.filter((x) => !isB2cl(x))) {
    const k = `${l.pos}|${n(l.rate)}`;
    const cur = b2csMap.get(k) ?? { pos: l.pos, supply: l.supplyType === 'INTER' ? 'Inter State' : 'Intra State', rate: n(l.rate), taxable: 0 };
    cur.taxable += n(l.taxable);
    b2csMap.set(k, cur);
  }
  const b2cs: Row[] = [...b2csMap.values()].sort((a, b) => a.pos.localeCompare(b.pos) || a.rate - b.rate).map((x) => ({
    Type: 'OE',
    'Place Of Supply': posLabel(x.pos),
    'Applicable % of Tax Rate': '',
    Rate: x.rate,
    'Taxable Value': r2(x.taxable),
    'Cess Amount': 0,
    'E-Commerce GSTIN': '',
  }));

  const noteRow = (g: ReturnType<typeof byInvoiceAndRate>[number]) => ({
    'Note Number': g.first.number,
    'Note Date': gstDate(g.first.date),
    'Note Type': 'C',
    'Place Of Supply': posLabel(g.first.pos),
    'Reverse Charge': 'N',
    'Note Supply Type': 'Regular B2B',
    'Note Value': r2(n(g.first.invoiceValue)),
    'Applicable % of Tax Rate': '',
    Rate: g.rate,
    'Taxable Value': r2(g.taxable),
    'Cess Amount': 0,
    'Original Invoice Number': g.first.originalNumber ?? '',
    'Original Invoice Date': g.first.originalDate ? gstDate(g.first.originalDate) : '',
  });
  const cdnr: Row[] = byInvoiceAndRate(cn.filter(registered)).map((g) => ({
    'GSTIN/UIN of Recipient': g.first.customerGstin,
    'Receiver Name': g.first.customerName,
    ...noteRow(g),
  }));
  const cdnur: Row[] = byInvoiceAndRate(cn.filter((l) => !registered(l))).map((g) => ({
    'UR Type': g.first.supplyType === 'INTER' ? 'B2CL' : 'B2CS',
    ...noteRow(g),
  }));

  const hsnMap = new Map<string, { hsn: string; desc: string; uqc: string; rate: number; qty: number; value: number; taxable: number; igst: number; cgst: number; sgst: number }>();
  for (const l of data.lines) {
    const sign = l.type === 'CREDIT_NOTE' ? -1 : 1;
    const k = `${l.hsnSac || '-'}|${n(l.rate)}`;
    const cur = hsnMap.get(k) ?? { hsn: l.hsnSac || '', desc: l.description || '', uqc: (l.unit || 'OTH').toUpperCase(), rate: n(l.rate), qty: 0, value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 };
    cur.qty += sign * n(l.quantity);
    cur.taxable += sign * n(l.taxable);
    cur.igst += sign * n(l.igst);
    cur.cgst += sign * n(l.cgst);
    cur.sgst += sign * n(l.sgst);
    cur.value += sign * (n(l.taxable) + n(l.igst) + n(l.cgst) + n(l.sgst));
    hsnMap.set(k, cur);
  }
  const hsn: Row[] = [...hsnMap.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate).map((h) => ({
    HSN: h.hsn,
    Description: h.desc,
    UQC: h.uqc,
    'Total Quantity': r2(h.qty),
    'Total Value': r2(h.value),
    Rate: h.rate,
    'Taxable Value': r2(h.taxable),
    'Integrated Tax Amount': r2(h.igst),
    'Central Tax Amount': r2(h.cgst),
    'State/UT Tax Amount': r2(h.sgst),
    'Cess Amount': 0,
  }));

  const docRange = (lines: Gstr1Line[], label: string): Row | null => {
    const nums = [...new Set(lines.map((l) => l.number))].sort();
    if (!nums.length) return null;
    return { 'Nature of Document': label, 'Sr. No. From': nums[0], 'Sr. No. To': nums[nums.length - 1], 'Total Number': nums.length, Cancelled: 0 };
  };
  const docs: Row[] = [docRange(inv, 'Invoices for outward supply'), docRange(cn, 'Credit Note')].filter((x): x is Row => x !== null);

  const sum = (rows: Row[], key: string) => r2(rows.reduce((a, r) => a + n(r[key]), 0));
  const summary: Row[] = [
    { Section: 'B2B', Records: b2b.length, 'Taxable Value': sum(b2b, 'Taxable Value') },
    { Section: 'B2CL', Records: b2cl.length, 'Taxable Value': sum(b2cl, 'Taxable Value') },
    { Section: 'B2CS', Records: b2cs.length, 'Taxable Value': sum(b2cs, 'Taxable Value') },
    { Section: 'CDNR (credit notes, registered)', Records: cdnr.length, 'Taxable Value': sum(cdnr, 'Taxable Value') },
    { Section: 'CDNUR (credit notes, unregistered)', Records: cdnur.length, 'Taxable Value': sum(cdnur, 'Taxable Value') },
    { Section: 'HSN', Records: hsn.length, 'Taxable Value': sum(hsn, 'Taxable Value') },
  ];

  return { summary, b2b, b2cl, b2cs, cdnr, cdnur, hsn, docs };
}
