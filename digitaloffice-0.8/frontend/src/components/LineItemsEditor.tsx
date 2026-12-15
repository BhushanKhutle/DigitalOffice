import { useMemo, useState, type ReactNode } from 'react';
import { inr } from '../lib/format';
import { calcLinePct, calcTotals, type LineCalc } from '../lib/gst';
import { GST_RATES } from '../lib/states';
import type { InvoiceItem, ProductView } from '../lib/types';
import { useIsDesktop } from '../lib/useMediaQuery';
import { BarcodeScanBar } from './BarcodeScanBar';
import { Icon } from './icons';
import { Button, inputCls } from './ui';

/** Editable GST line items shared by Quotations and Purchases. `discount` is a PERCENTAGE (0-100). */
export interface EditLine {
  productId?: number;
  description: string;
  hsnSac: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discount: string;
  taxRate: string;
}

/** % to show when editing a saved line. Older lines stored only a rupee discount, so convert it back. */
export function discountPctOf(i: { discount?: number; discountPercent?: number | null; quantity: number; unitPrice: number }): string {
  if (i.discountPercent != null) return Number(i.discountPercent) ? String(Number(i.discountPercent)) : '';
  const gross = Number(i.quantity) * Number(i.unitPrice);
  const d = Number(i.discount ?? 0);
  return d && gross ? String(Math.round((d / gross) * 10000) / 100) : '';
}

/** Short label for printed documents: "5%" (or the rupee amount for old documents). */
export function discountLabel(i: { discount?: number; discountPercent?: number | null }): string {
  if (i.discountPercent != null && Number(i.discountPercent) > 0) return `${Number(i.discountPercent)}%`;
  if (Number(i.discount ?? 0) > 0) return Number(i.discount).toFixed(2);
  return '-';
}

export const blankLine = (): EditLine => ({
  description: '', hsnSac: '', quantity: '1', unit: 'NOS', unitPrice: '', discount: '', taxRate: '18',
});

export const linesFromItems = (items: InvoiceItem[]): EditLine[] =>
  items.map((i) => ({
    productId: i.productId, description: i.description, hsnSac: i.hsnSac ?? '', quantity: String(i.quantity),
    unit: i.unit ?? '', unitPrice: String(i.unitPrice), discount: discountPctOf(i),
    taxRate: String(Number(i.taxRate)),
  }));

export const toItemRequests = (lines: EditLine[]) =>
  lines.map((l) => ({
    productId: l.productId ?? null,
    description: l.description,
    hsnSac: l.hsnSac,
    quantity: Number(l.quantity),
    unit: l.unit,
    unitPrice: Number(l.unitPrice || 0),
    discount: 0,
    discountPercent: Number(l.discount || 0),
    taxRate: Number(l.taxRate),
  }));

export function useLineCalcs(lines: EditLine[], intra: boolean) {
  const calcs = useMemo(
    () => lines.map((l) => calcLinePct(Number(l.quantity), Number(l.unitPrice), Number(l.discount), Number(l.taxRate), intra)),
    [lines, intra],
  );
  return { calcs, totals: calcTotals(calcs) };
}

/** Labelled cell for the mobile line card. */
export function LineCardField({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </div>
  );
}

/** Header row of a mobile line card: "Item 2", amount, remove button. */
export function LineCardHeader({ index, amount, onRemove }: { index: number; amount: ReactNode; onRemove?: () => void }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-slate-500">Item {index + 1}</span>
      <span className="flex items-center gap-2">
        <span className="text-sm font-semibold tabular-nums text-slate-900">{amount}</span>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove item ${index + 1}`}
            className="rounded-md p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
            <Icon name="close" className="h-4 w-4" />
          </button>
        )}
      </span>
    </div>
  );
}

export function LineItemsEditor({ lines, setLines, products, calcs, priceFrom = 'salePrice', showStock = false, scanPath }: {
  lines: EditLine[];
  setLines: (fn: (ls: EditLine[]) => EditLine[]) => void;
  products: ProductView[];
  calcs: LineCalc[];
  priceFrom?: 'salePrice' | 'purchasePrice';
  /** Show an "Avl. Stock" column (information only - quotations are not blocked on stock). */
  showStock?: boolean;
  /** Enables the barcode scan bar; returns the lookup API path for a scanned code. */
  scanPath?: (code: string) => string;
}) {
  const isDesktop = useIsDesktop();
  const update = (idx: number, patch: Partial<EditLine>) => setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  const remove = (idx: number) => setLines((ls) => ls.filter((_, i) => i !== idx));
  const [scanned, setScanned] = useState<ProductView[]>([]);
  const allProducts = useMemo(
    () => [...products, ...scanned.filter((s) => !products.some((p) => p.product.id === s.product.id))],
    [products, scanned],
  );
  const byId = useMemo(() => new Map(allProducts.map((p) => [p.product.id, p])), [allProducts]);
  const usedQty = useMemo(() => {
    const m = new Map<number, number>();
    for (const l of lines) if (l.productId) m.set(l.productId, (m.get(l.productId) ?? 0) + (Number(l.quantity) || 0));
    return m;
  }, [lines]);

  const addScanned = (pv: ProductView) => {
    const p = pv.product;
    if (!products.some((x) => x.product.id === p.id)) setScanned((s) => [...s, pv]);
    setLines((ls) => {
      const existing = ls.findIndex((l) => l.productId === p.id);
      if (existing >= 0) return ls.map((l, i) => (i === existing ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) } : l));
      const filled: EditLine = {
        productId: p.id, description: p.name, hsnSac: p.hsnSac ?? '', quantity: '1', unit: p.unit,
        unitPrice: String(p[priceFrom] ?? 0), discount: '', taxRate: String(Number(p.taxRate)),
      };
      const empty = ls.findIndex((l) => !l.productId && !l.description.trim());
      return empty >= 0 ? ls.map((l, i) => (i === empty ? filled : l)) : [...ls, filled];
    });
  };

  const pick = (idx: number, id: string) => {
    const p = allProducts.find((x) => String(x.product.id) === id)?.product;
    if (!p) {
      update(idx, { productId: undefined });
      return;
    }
    update(idx, {
      productId: p.id, description: p.name, hsnSac: p.hsnSac ?? '', unit: p.unit,
      unitPrice: String(p[priceFrom] ?? 0), taxRate: String(Number(p.taxRate)),
    });
  };

  /** The editable controls of one line; laid out as a table row (desktop) or a card (mobile). */
  const cells = (l: EditLine, idx: number) => ({
    product: (
      <select className={inputCls} value={l.productId ?? ''} onChange={(e) => pick(idx, e.target.value)} aria-label="Product">
        <option value="">- free text -</option>
        {allProducts.filter((p) => p.product.active).map((p) => (
          <option key={p.product.id} value={p.product.id}>
            {p.product.name}{p.product.sku ? ` (${p.product.sku})` : ''}
            {showStock && !p.product.service ? ` - Stock: ${Number(p.stock)}` : ''}
          </option>
        ))}
      </select>
    ),
    description: <input className={inputCls} value={l.description} onChange={(e) => update(idx, { description: e.target.value })} required aria-label="Description" />,
    hsn: <input className={inputCls} value={l.hsnSac} inputMode="numeric" onChange={(e) => update(idx, { hsnSac: e.target.value })} aria-label="HSN/SAC" />,
    qty: <input className={inputCls} type="number" inputMode="decimal" step="0.001" min="0.001" value={l.quantity} onChange={(e) => update(idx, { quantity: e.target.value })} required aria-label="Quantity" />,
    stock: <StockInfo pv={l.productId ? byId.get(l.productId) : undefined} used={l.productId ? usedQty.get(l.productId) ?? 0 : 0} />,
    unit: <input className={inputCls} value={l.unit} onChange={(e) => update(idx, { unit: e.target.value })} aria-label="Unit" />,
    rate: <input className={inputCls} type="number" inputMode="decimal" step="0.01" min="0" value={l.unitPrice} onChange={(e) => update(idx, { unitPrice: e.target.value })} required aria-label="Rate" />,
    disc: (
      <>
        <input className={inputCls} type="number" inputMode="decimal" step="0.01" min="0" max="100" placeholder="0" value={l.discount}
          onChange={(e) => update(idx, { discount: e.target.value })} aria-label="Discount %" />
        {Number(l.discount) > 0 && calcs[idx] && <div className="mt-0.5 text-[11px] text-slate-400">- {inr(calcs[idx].discount)}</div>}
      </>
    ),
    gst: (
      <select className={inputCls} value={l.taxRate} onChange={(e) => update(idx, { taxRate: e.target.value })} aria-label="GST rate">
        {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
      </select>
    ),
    amount: inr(calcs[idx]?.total),
  });

  return (
    <div>
      {scanPath && <BarcodeScanBar lookupPath={scanPath} onProduct={addScanned} />}
      {isDesktop ? (
        <div className="-mx-5 max-w-[calc(100%+2.5rem)] touch-pan-x overscroll-x-contain overflow-x-auto">
          <table className={`w-full ${showStock ? 'min-w-[1020px]' : 'min-w-[920px]'} text-sm`}>
            <thead>
              <tr className="text-left text-xs uppercase text-slate-500">
                <th className="px-2 py-1">Product</th><th className="px-2 py-1">Description</th><th className="px-2 py-1">HSN/SAC</th>
                <th className="px-2 py-1">Qty</th>
                {showStock && <th className="px-2 py-1" title="Stock in hand now; the small number is what is left if this is sold">Avl. Stock</th>}
                <th className="px-2 py-1">Unit</th><th className="px-2 py-1">Rate</th>
                <th className="px-2 py-1">Disc %</th><th className="px-2 py-1">GST %</th><th className="px-2 py-1 text-right">Amount</th><th />
              </tr>
            </thead>
            <tbody>
              {lines.map((l, idx) => {
                const c = cells(l, idx);
                return (
                  <tr key={idx} className="align-top">
                    <td className="w-44 px-2 py-1">{c.product}</td>
                    <td className="px-2 py-1">{c.description}</td>
                    <td className="w-24 px-2 py-1">{c.hsn}</td>
                    <td className="w-20 px-2 py-1">{c.qty}</td>
                    {showStock && <td className="w-24 px-2 py-1">{c.stock}</td>}
                    <td className="w-20 px-2 py-1">{c.unit}</td>
                    <td className="w-28 px-2 py-1">{c.rate}</td>
                    <td className="w-24 px-2 py-1">{c.disc}</td>
                    <td className="w-24 px-2 py-1">{c.gst}</td>
                    <td className="px-2 py-1 pt-3 text-right tabular-nums">{c.amount}</td>
                    <td className="px-2 py-1 pt-2">
                      {lines.length > 1 && (
                        <button type="button" className="text-rose-500 hover:text-rose-700" title="Remove line" aria-label="Remove line" onClick={() => remove(idx)}>&times;</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {lines.map((l, idx) => {
            const c = cells(l, idx);
            return (
              <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                <LineCardHeader index={idx} amount={c.amount} onRemove={lines.length > 1 ? () => remove(idx) : undefined} />
                <div className="space-y-2">
                  <LineCardField label="Product">{c.product}</LineCardField>
                  <LineCardField label="Description">{c.description}</LineCardField>
                  <div className="grid grid-cols-2 gap-2">
                    <LineCardField label="Qty">{c.qty}</LineCardField>
                    <LineCardField label="Rate">{c.rate}</LineCardField>
                    <LineCardField label="Disc %">{c.disc}</LineCardField>
                    <LineCardField label="GST %">{c.gst}</LineCardField>
                    <LineCardField label="Unit">{c.unit}</LineCardField>
                    <LineCardField label="HSN/SAC">{c.hsn}</LineCardField>
                  </div>
                  {showStock && l.productId && <LineCardField label="Avl. stock">{c.stock}</LineCardField>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Button variant="secondary" className="mt-3" onClick={() => setLines((ls) => [...ls, blankLine()])}>+ Add line</Button>
    </div>
  );
}

/** Stock in hand, and what's left after all lines of this product. Amber = will need restocking, red = short. */
export function StockInfo({ pv, used }: { pv?: ProductView; used: number }) {
  if (!pv) return <span className="block pt-2 text-xs text-slate-300">-</span>;
  if (pv.product.service) return <span className="block pt-2 text-xs text-slate-400">Service</span>;
  const stock = Number(pv.stock);
  const after = stock - used;
  const low = Number(pv.product.lowStockThreshold);
  const tone = after < 0 ? 'text-rose-600' : low > 0 && after <= low ? 'text-amber-600' : 'text-emerald-700';
  return (
    <div className="pt-1.5 leading-tight" title={`In stock: ${stock} ${pv.product.unit}. After this: ${after}.`}>
      <div className={`font-semibold tabular-nums ${tone}`}>{stock.toLocaleString('en-IN')} <span className="text-xs font-normal">{pv.product.unit}</span></div>
      <div className={`text-[11px] tabular-nums ${after < 0 ? 'font-semibold text-rose-600' : 'text-slate-400'}`}>
        {after < 0 ? `Short by ${(-after).toLocaleString('en-IN')}` : `Left: ${after.toLocaleString('en-IN')}`}
      </div>
    </div>
  );
}

export function TaxTotals({ totals, intra }: { totals: ReturnType<typeof calcTotals>; intra: boolean }) {
  const row = (label: string, v: number) => (
    <div className="flex justify-between text-slate-600"><dt>{label}</dt><dd className="tabular-nums">{inr(v)}</dd></div>
  );
  return (
    <dl className="w-full max-w-xs space-y-1 text-sm">
      {row('Subtotal', totals.subtotal)}
      {totals.discount > 0 && row('Discount', -totals.discount)}
      {row('Taxable value', totals.taxable)}
      {intra ? <>{row('CGST', totals.cgst)}{row('SGST', totals.sgst)}</> : row('IGST', totals.igst)}
      {totals.roundOff !== 0 && row('Round off', totals.roundOff)}
      <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold">
        <dt>Total</dt><dd className="tabular-nums">{inr(totals.grand)}</dd>
      </div>
    </dl>
  );
}
