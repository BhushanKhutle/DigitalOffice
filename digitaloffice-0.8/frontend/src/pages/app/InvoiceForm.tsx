import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Field, inputCls, PageHeader } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { inr, isoDate, num } from '../../lib/format';
import { BarcodeScanBar } from '../../components/BarcodeScanBar';
import { discountPctOf, LineCardField, LineCardHeader } from '../../components/LineItemsEditor';
import { useIsDesktop } from '../../lib/useMediaQuery';
import { calcLinePct, calcTotals } from '../../lib/gst';
import { GST_RATES, STATES } from '../../lib/states';
import type { Customer, Invoice, ProductView } from '../../lib/types';

interface Line {
  productId?: number;
  description: string;
  hsnSac: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discount: string;
  taxRate: string;
}

const blankLine = (): Line => ({ description: '', hsnSac: '', quantity: '1', unit: 'NOS', unitPrice: '', discount: '', taxRate: '18' });

export default function InvoiceForm() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fromId = params.get('from');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<ProductView[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [pos, setPos] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(isoDate());
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>([blankLine()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isDesktop = useIsDesktop();

  useEffect(() => {
    if (!business) return;
    api<Customer[]>(biz('/customers')).then(setCustomers).catch(() => undefined);
    api<ProductView[]>(biz('/products')).then(setProducts).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  // "Duplicate invoice": prefill from an existing invoice
  useEffect(() => {
    if (!fromId || !business) return;
    api<Invoice>(biz(`/invoices/${fromId}`)).then((inv) => {
      setCustomerId(inv.customerId ? String(inv.customerId) : '');
      setCustomerName(inv.customerName);
      setCustomerGstin(inv.customerGstin ?? '');
      setCustomerAddress(inv.customerAddress ?? '');
      setPos(inv.placeOfSupplyStateCode);
      setNotes(inv.notes ?? '');
      setLines(inv.items.map((i) => ({
        productId: i.productId, description: i.description, hsnSac: i.hsnSac ?? '', quantity: String(i.quantity),
        unit: i.unit ?? '', unitPrice: String(i.unitPrice), discount: discountPctOf(i), taxRate: String(Number(i.taxRate)),
      })));
    }).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromId, business?.id]);

  const customer = customers.find((c) => String(c.id) === customerId);
  const effectivePos = pos || customer?.stateCode || business?.stateCode || '';
  const intra = effectivePos === business?.stateCode;

  const calcs = useMemo(
    () => lines.map((l) => calcLinePct(Number(l.quantity), Number(l.unitPrice), Number(l.discount), Number(l.taxRate), intra)),
    [lines, intra],
  );
  const totals = calcTotals(calcs);

  const updateLine = (idx: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));

  // Live stock: current balance per product, and how much each product's lines on this invoice use up.
  const productById = useMemo(() => new Map(products.map((p) => [p.product.id, p])), [products]);
  const usedOnInvoice = useMemo(() => {
    const m = new Map<number, number>();
    for (const l of lines) if (l.productId) m.set(l.productId, (m.get(l.productId) ?? 0) + (Number(l.quantity) || 0));
    return m;
  }, [lines]);
  const shortLines = lines.filter((l) => {
    const pv = l.productId ? productById.get(l.productId) : undefined;
    return pv && !pv.product.service && Number(pv.stock) - (usedOnInvoice.get(pv.product.id) ?? 0) < 0;
  });

  /** Barcode scan: add 1 to an existing line of this product, or fill the first empty line, or add a new line. */
  const addScanned = (pv: ProductView) => {
    const p = pv.product;
    if (!p.service && Number(pv.stock) <= 0) {
      setError(`${p.name} is out of stock and cannot be invoiced.`);
      return;
    }
    setProducts((list) => (list.some((x) => x.product.id === p.id) ? list : [...list, pv]));
    setLines((ls) => {
      const existing = ls.findIndex((l) => l.productId === p.id);
      if (existing >= 0) {
        return ls.map((l, i) => (i === existing ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) } : l));
      }
      const filled: Line = {
        productId: p.id, description: p.name, hsnSac: p.hsnSac ?? '', quantity: '1', unit: p.unit,
        unitPrice: String(p.salePrice), discount: '', taxRate: String(Number(p.taxRate)),
      };
      const empty = ls.findIndex((l) => !l.productId && !l.description.trim());
      return empty >= 0 ? ls.map((l, i) => (i === empty ? filled : l)) : [...ls, filled];
    });
  };

  const pickProduct = (idx: number, id: string) => {
    const p = products.find((x) => String(x.product.id) === id)?.product;
    if (!p) {
      updateLine(idx, { productId: undefined });
      return;
    }
    updateLine(idx, {
      productId: p.id, description: p.name, hsnSac: p.hsnSac ?? '', unit: p.unit,
      unitPrice: String(p.salePrice), taxRate: String(Number(p.taxRate)),
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const inv = await api<Invoice>(biz('/invoices'), {
        method: 'POST',
        body: {
          customerId: customerId ? Number(customerId) : null,
          customerName: customer ? customer.name : customerName,
          customerGstin: customer ? '' : customerGstin,
          customerAddress: customer ? '' : customerAddress,
          placeOfSupplyStateCode: effectivePos,
          invoiceDate,
          dueDate: dueDate || null,
          notes,
          items: lines.map((l) => ({
            productId: l.productId ?? null,
            description: l.description,
            hsnSac: l.hsnSac,
            quantity: Number(l.quantity),
            unit: l.unit,
            unitPrice: Number(l.unitPrice || 0),
            discount: 0,
            discountPercent: Number(l.discount || 0),
            taxRate: Number(l.taxRate),
          })),
        },
      });
      navigate(`/app/invoices/${inv.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="New GST invoice" subtitle="Tax is calculated automatically from the place of supply." />
      {error && <Alert>{error}</Alert>}
      {!business?.stateCode && <Alert>Set your business state in Business Profile first.</Alert>}
      <form onSubmit={submit} className="space-y-6">
        <Card title="Bill to">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Customer">
              <select className={inputCls} value={customerId} onChange={(e) => { setCustomerId(e.target.value); setPos(''); }}>
                <option value="">Walk-in / one-time customer</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            {!customer && (
              <>
                <Field label="Customer name *"><input className={inputCls} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required={!customer} /></Field>
                <Field label="Customer GSTIN"><input className={inputCls} value={customerGstin} maxLength={15} onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())} /></Field>
                <div className="md:col-span-3"><Field label="Address"><input className={inputCls} value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} /></Field></div>
              </>
            )}
            <Field label="Place of supply" hint={intra ? 'Intra-state: CGST + SGST' : 'Inter-state: IGST'}>
              <select className={inputCls} value={effectivePos} onChange={(e) => setPos(e.target.value)}>
                {STATES.map((s) => <option key={s.code} value={s.code}>{s.code} - {s.name}</option>)}
              </select>
            </Field>
            <Field label="Invoice date"><input className={inputCls} type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} required /></Field>
            <Field label="Due date"><input className={inputCls} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
          </div>
        </Card>

        <Card title="Items" actions={<Button variant="secondary" onClick={() => setLines((ls) => [...ls, blankLine()])}>+ Add line</Button>}>
          <BarcodeScanBar lookupPath={(c) => biz(`/products/lookup?code=${encodeURIComponent(c)}`)} onProduct={addScanned} />
          {(() => {
            /** Same controls for the desktop table row and the mobile card. */
            const cells = (l: Line, idx: number) => ({
              product: (
                <select className={inputCls} value={l.productId ?? ''} onChange={(e) => pickProduct(idx, e.target.value)} aria-label="Product">
                  <option value="">-</option>
                  {products.filter((p) => p.product.active).map((p) => {
                    const out = !p.product.service && Number(p.stock) <= 0;
                    return (
                      <option key={p.product.id} value={p.product.id} disabled={out && l.productId !== p.product.id}>
                        {p.product.name}{p.product.service ? '' : out ? ' (Out of stock)' : ` (Stock: ${num(p.stock, 3)})`}
                      </option>
                    );
                  })}
                </select>
              ),
              description: <input className={inputCls} value={l.description} onChange={(e) => updateLine(idx, { description: e.target.value })} required aria-label="Description" />,
              hsn: <input className={inputCls} value={l.hsnSac} inputMode="numeric" onChange={(e) => updateLine(idx, { hsnSac: e.target.value })} aria-label="HSN/SAC" />,
              qty: <input className={inputCls} type="number" inputMode="decimal" step="0.001" min="0.001" value={l.quantity} onChange={(e) => updateLine(idx, { quantity: e.target.value })} required aria-label="Quantity" />,
              stock: <StockCell pv={l.productId ? productById.get(l.productId) : undefined} used={l.productId ? usedOnInvoice.get(l.productId) ?? 0 : 0} />,
              unit: <input className={inputCls} value={l.unit} onChange={(e) => updateLine(idx, { unit: e.target.value })} aria-label="Unit" />,
              rate: <input className={inputCls} type="number" inputMode="decimal" step="0.01" min="0" value={l.unitPrice} onChange={(e) => updateLine(idx, { unitPrice: e.target.value })} required aria-label="Rate" />,
              disc: (
                <>
                  <input className={inputCls} type="number" inputMode="decimal" step="0.01" min="0" max="100" placeholder="0" value={l.discount}
                    onChange={(e) => updateLine(idx, { discount: e.target.value })} aria-label="Discount %" />
                  {Number(l.discount) > 0 && calcs[idx] && <div className="mt-0.5 text-[11px] text-slate-400">- {inr(calcs[idx].discount)}</div>}
                </>
              ),
              gst: (
                <select className={inputCls} value={l.taxRate} onChange={(e) => updateLine(idx, { taxRate: e.target.value })} aria-label="GST rate">
                  {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                </select>
              ),
            });
            const remove = (idx: number) => setLines((ls) => ls.filter((_, i) => i !== idx));

            return isDesktop ? (
              <div className="-mx-5 max-w-[calc(100%+2.5rem)] touch-pan-x overscroll-x-contain overflow-x-auto">
                <table className="w-full min-w-[1000px] text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-slate-500">
                      <th className="px-2 py-1">Product</th><th className="px-2 py-1">Description</th><th className="px-2 py-1">HSN/SAC</th>
                      <th className="px-2 py-1">Qty</th>
                      <th className="px-2 py-1" title="Stock in hand now. The small number shows what will be left after this invoice.">Avl. Stock</th>
                      <th className="px-2 py-1">Unit</th><th className="px-2 py-1">Rate</th>
                      <th className="px-2 py-1">Disc %</th><th className="px-2 py-1">GST %</th><th className="px-2 py-1 text-right">Amount</th><th />
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l, idx) => {
                      const c = cells(l, idx);
                      return (
                        <tr key={idx} className="align-top">
                          <td className="px-2 py-1 w-40">{c.product}</td>
                          <td className="px-2 py-1">{c.description}</td>
                          <td className="px-2 py-1 w-24">{c.hsn}</td>
                          <td className="px-2 py-1 w-20">{c.qty}</td>
                          <td className="w-24 px-2 py-1">{c.stock}</td>
                          <td className="px-2 py-1 w-20">{c.unit}</td>
                          <td className="px-2 py-1 w-28">{c.rate}</td>
                          <td className="px-2 py-1 w-24">{c.disc}</td>
                          <td className="px-2 py-1 w-24">{c.gst}</td>
                          <td className="px-2 py-1 pt-3 text-right tabular-nums">{inr(calcs[idx]?.total)}</td>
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
                      <LineCardHeader index={idx} amount={inr(calcs[idx]?.total)} onRemove={lines.length > 1 ? () => remove(idx) : undefined} />
                      <div className="space-y-2">
                        <LineCardField label="Product">{c.product}</LineCardField>
                        <LineCardField label="Description">{c.description}</LineCardField>
                        <div className="grid grid-cols-2 gap-2">
                          <LineCardField label="Qty">{c.qty}</LineCardField>
                          <LineCardField label="Avl. stock">{c.stock}</LineCardField>
                          <LineCardField label="Rate">{c.rate}</LineCardField>
                          <LineCardField label="Disc %">{c.disc}</LineCardField>
                          <LineCardField label="GST %">{c.gst}</LineCardField>
                          <LineCardField label="Unit">{c.unit}</LineCardField>
                          <LineCardField label="HSN/SAC" className="col-span-2">{c.hsn}</LineCardField>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <Button variant="secondary" onClick={() => setLines((ls) => [...ls, blankLine()])}>+ Add line</Button>
              </div>
            );
          })()}

          {shortLines.length > 0 && (
            <div className="mt-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              <b>Invoice cannot be saved: not enough stock</b> for {[...new Set(shortLines.map((l) => l.description || 'item'))].join(', ')}.
              Reduce the quantity, remove the line, or record a purchase / stock inward first.
            </div>
          )}

          <div className="mt-4 flex flex-col gap-4 md:flex-row md:justify-between">
            <div className="md:w-1/2">
              <Field label="Notes / terms"><textarea className={inputCls} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            </div>
            <dl className="w-full max-w-xs space-y-1 text-sm">
              <Row label="Subtotal" value={totals.subtotal} />
              {totals.discount > 0 && <Row label="Discount" value={-totals.discount} />}
              <Row label="Taxable value" value={totals.taxable} />
              {intra ? (<><Row label="CGST" value={totals.cgst} /><Row label="SGST" value={totals.sgst} /></>) : <Row label="IGST" value={totals.igst} />}
              {totals.roundOff !== 0 && <Row label="Round off" value={totals.roundOff} />}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold">
                <dt>Total</dt><dd className="tabular-nums">{inr(totals.grand)}</dd>
              </div>
            </dl>
          </div>
        </Card>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate('/app/invoices')}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!business?.stateCode || shortLines.length > 0}
            title={shortLines.length > 0 ? 'Not enough stock for one or more items' : undefined}>
            {busy ? 'Saving...' : 'Save & issue invoice'}
          </Button>
        </div>
      </form>
    </>
  );
}

/** Available stock for a line: current balance, plus what remains after every line of this product on the invoice. */
function StockCell({ pv, used }: { pv?: ProductView; used: number }) {
  if (!pv) return <span className="block pt-2 text-xs text-slate-300">-</span>;
  if (pv.product.service) return <span className="block pt-2 text-xs text-slate-400">Service</span>;
  const stock = Number(pv.stock);
  const after = stock - used;
  const low = Number(pv.product.lowStockThreshold);
  const tone = after < 0 ? 'text-rose-600' : low > 0 && after <= low ? 'text-amber-600' : 'text-emerald-700';
  return (
    <div className="pt-1.5 leading-tight" title={`In stock: ${stock} ${pv.product.unit}. After this invoice: ${after}.`}>
      <div className={`font-semibold tabular-nums ${tone}`}>{num(stock, 3)} <span className="text-xs font-normal">{pv.product.unit}</span></div>
      <div className={`text-[11px] tabular-nums ${after < 0 ? 'font-semibold text-rose-600' : 'text-slate-400'}`}>
        {after < 0 ? `Short by ${num(-after, 3)}` : `Left: ${num(after, 3)}`}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between text-slate-600">
      <dt>{label}</dt>
      <dd className="tabular-nums">{inr(value)}</dd>
    </div>
  );
}
