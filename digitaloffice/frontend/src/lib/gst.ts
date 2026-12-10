/**
 * Client-side preview that mirrors backend GstCalculator. The server is authoritative:
 * saved invoices always use server-computed values.
 */
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface LineCalc {
  gross: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

/** Line with the discount given as a percentage of qty x rate (mirrors backend GstCalculator.percentDiscount). */
export function calcLinePct(qty: number, price: number, discountPct: number, rate: number, intra: boolean): LineCalc {
  const gross = r2((qty || 0) * (price || 0));
  const pct = Math.min(100, Math.max(0, discountPct || 0));
  return calcLine(qty, price, r2((gross * pct) / 100), rate, intra);
}

export function calcLine(qty: number, price: number, discount: number, rate: number, intra: boolean): LineCalc {
  const gross = r2((qty || 0) * (price || 0));
  const disc = r2(discount || 0);
  const taxable = r2(gross - disc);
  let cgst = 0, sgst = 0, igst = 0;
  if (intra) {
    cgst = r2((taxable * (rate || 0)) / 2 / 100);
    sgst = cgst;
  } else {
    igst = r2((taxable * (rate || 0)) / 100);
  }
  return { gross, discount: disc, taxable, cgst, sgst, igst, total: r2(taxable + cgst + sgst + igst) };
}

export function calcTotals(lines: LineCalc[]) {
  const sum = (k: keyof LineCalc) => r2(lines.reduce((a, l) => a + l[k], 0));
  const taxable = sum('taxable');
  const cgst = sum('cgst');
  const sgst = sum('sgst');
  const igst = sum('igst');
  const exact = r2(taxable + cgst + sgst + igst);
  const grand = Math.round(exact);
  return { subtotal: sum('gross'), discount: sum('discount'), taxable, cgst, sgst, igst, roundOff: r2(grand - exact), grand };
}
