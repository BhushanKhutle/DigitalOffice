import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarcodeScanBar } from '../../components/BarcodeScanBar';
import { Alert, Badge, Button, Card, Field, inputCls, Spinner } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { calcLinePct, calcTotals } from '../../lib/gst';
import { inr, num } from '../../lib/format';
import type { Customer, ProductView } from '../../lib/types';

interface Terminal { id: number; code: string; name: string; active: boolean }
interface Shift { id: number; terminalId: number; openedBy: number; openedAt: string; openingCash: number; status: 'OPEN' | 'CLOSED' }
interface ShiftCashSummary { openingCash: number; cashSales: number; upiSales: number; cardSales: number; totalSales: number; changeGiven: number; expectedClosingCash: number }
interface CartLine { product: ProductView; quantity: string; discountPercent: string }
type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'SPLIT';

const panel = 'rounded-2xl border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)]';
const smallLabel = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400';

// randomUUID() may be unavailable on insecure HTTP origins in some browsers.
// Prefer cryptographically strong getRandomValues() when randomUUID() is unavailable.
function createCheckoutKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  // Last-resort uniqueness fallback; this key is for idempotency, not authentication.
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

export default function POS() {
  const { business, isManager } = useBusiness();
  const navigate = useNavigate();
  const biz = useBizPath();
  const [products, setProducts] = useState<ProductView[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [terminalId, setTerminalId] = useState('');
  const [shift, setShift] = useState<Shift | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [openingCash, setOpeningCash] = useState('0');
  const [closingCash, setClosingCash] = useState('');
  const [cashSummary, setCashSummary] = useState<ShiftCashSummary | null>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CASH');
  const [splitCash, setSplitCash] = useState('');
  const [splitCashReceived, setSplitCashReceived] = useState('');
  const [splitDigital, setSplitDigital] = useState('');
  const [splitDigitalMode, setSplitDigitalMode] = useState<'UPI' | 'CARD'>('UPI');
  // POS_PHASE4_CASHIER_EXPERIENCE_V1
  const [cashReceived, setCashReceived] = useState('');
  const [digitalReference, setDigitalReference] = useState('');
  const [splitDigitalReference, setSplitDigitalReference] = useState('');
  const [digitalConfirmed, setDigitalConfirmed] = useState(false);
  const [checkoutKey, setCheckoutKey] = useState(() => createCheckoutKey());
  const [clock, setClock] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [completedInvoice, setCompletedInvoice] = useState<{ id: number; number: string; total: number } | null>(null);

  const load = async () => {
    setLoading(true); setError('');
    try {
      const [p, c, t] = await Promise.all([
        api<ProductView[]>(biz('/products')),
        api<Customer[]>(biz('/customers')),
        api<Terminal[]>(biz('/pos/terminals')),
      ]);
      setProducts(p); setCustomers(c); setTerminals(t.filter(x => x.active));
      setTerminalId(cur => cur && t.some(x => x.id === Number(cur) && x.active) ? cur : String(t.find(x => x.active)?.id ?? ''));
    } catch (e) { setError(errorMessage(e)); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (business) void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [business?.id]);
  useEffect(() => {
    let alive = true;
    // Clear the previous terminal's shift immediately; ignore responses from superseded requests.
    setShift(null);
    setCashSummary(null);
    setClosingCash('');
    if (!terminalId || !business) return () => { alive = false; };
    api<Record<string, unknown>>(biz(`/pos/shifts/active?terminalId=${terminalId}`))
      .then(s => { if (alive) setShift(s.id ? s as unknown as Shift : null); })
      .catch(e => { if (alive) setError(errorMessage(e)); });
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
    return () => { alive = false; };
  }, [terminalId, business?.id]);
  useEffect(() => { const timer = window.setInterval(() => setClock(new Date()), 30_000); return () => window.clearInterval(timer); }, []);

  const customer = customers.find(c => String(c.id) === customerId);
  const placeOfSupply = customer?.stateCode || business?.stateCode || '';
  const intra = placeOfSupply === (business?.stateCode || '');
  // Search suggestions are shown only after the cashier enters a query.
  // The POS never renders a browsable product catalogue.
  const searchMatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return products
      .filter(({ product: p }) => p.active &&
        `${p.name} ${p.sku ?? ''} ${p.barcode ?? ''}`.toLowerCase().includes(query))
      .slice(0, 8);
  }, [products, search]);
  const lineCalcs = useMemo(() => cart.map(l => calcLinePct(Number(l.quantity), Number(l.product.product.salePrice), Number(l.discountPercent), Number(l.product.product.taxRate), intra)), [cart, intra]);
  const totals = calcTotals(lineCalcs);

  // POS_CONFIRMATION_INVALIDATION_V1: confirmation is valid only for unchanged bill/payment inputs.
  useEffect(() => {
    setDigitalConfirmed(false);
  }, [cart, totals.grand, splitCash, splitDigital, splitDigitalMode, paymentMode]);
  const change = 0;
  const itemCount = cart.reduce((sum, line) => sum + Math.max(0, Number(line.quantity) || 0), 0);

  const add = (pv: ProductView) => {
    if (!pv.product.service && Number(pv.stock) <= 0) { setError(`${pv.product.name} is out of stock.`); return; }
    setError(''); setNotice(''); setSearch('');
    setCart(items => {
      const old = items.find(x => x.product.product.id === pv.product.id);
      if (old) return items.map(x => x.product.product.id === pv.product.id ? { ...x, quantity: String(Number(x.quantity) + 1) } : x);
      return [...items, { product: pv, quantity: '1', discountPercent: '0' }];
    });
  };
  const patch = (id: number, value: Partial<CartLine>) => setCart(items => items.map(x => x.product.product.id === id ? { ...x, ...value } : x));
  const createTerminal = async () => {
    setBusy(true); setError('');
    try { const t = await api<Terminal>(biz('/pos/terminals'), { method: 'POST', body: { code: 'MAIN', name: 'Main Counter', active: true } }); setTerminals([t]); setTerminalId(String(t.id)); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const openShift = async () => {
    setBusy(true); setError('');
    try { setShift(await api<Shift>(biz('/pos/shifts/open'), { method: 'POST', body: { terminalId: Number(terminalId), openingCash: Number(openingCash || 0) } })); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const closeShift = async () => {
    if (!shift) return;
    setBusy(true); setError('');
    try { await api(biz(`/pos/shifts/${shift.id}/close`), { method: 'POST', body: { actualCash: Number(closingCash || 0), notes: null } }); setShift(null); setClosingCash(''); setCashSummary(null); setCart([]); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  const checkout = async () => {
    // POS_SPLIT_AMOUNT_VALIDATION_V1: reject invalid split tenders before checkout.
    if (paymentMode === 'SPLIT') {
      const cash = Number(splitCash || 0);
      const digital = Number(splitDigital || 0);
      const cashTenderReceived = Number(splitCashReceived === '' ? cash : splitCashReceived);
      if (
        !Number.isFinite(cash) ||
        !Number.isFinite(digital) ||
        !Number.isFinite(cashTenderReceived) ||
        cash < 0 ||
        digital < 0 ||
        cashTenderReceived < cash ||
        Math.abs(cash + digital - totals.grand) > 0.01
      ) {
        setError('Enter valid split allocations covering the bill, and cash received at least equal to the cash portion.');
        return;
      }
    }
    if (!shift || !cart.length || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const cashTenderReceived = Number(cashReceived || totals.grand);
      if (paymentMode === 'CASH' && (!Number.isFinite(cashTenderReceived) || cashTenderReceived < totals.grand)) {
        throw new Error(`Cash received must be at least ${inr(totals.grand)}.`);
      }
      const tenderList = paymentMode === 'SPLIT'
        ? [
            ...(Number(splitCash) > 0 ? [{
              amount: Number(splitCashReceived === '' ? splitCash : splitCashReceived),
              mode: 'CASH', reference: ''
            }] : []),
            ...(Number(splitDigital) > 0 ? [{ amount: Number(splitDigital), mode: splitDigitalMode, reference: splitDigitalReference.trim() }] : []),
          ]
        : [{ amount: paymentMode === 'CASH' ? cashTenderReceived : totals.grand,
             mode: paymentMode, reference: paymentMode === 'CASH' ? '' : digitalReference.trim() }];
      const needsDigitalConfirmation = paymentMode === 'UPI' || paymentMode === 'CARD' ||
        (paymentMode === 'SPLIT' && Number(splitDigital) > 0);
      if (needsDigitalConfirmation && !digitalConfirmed) {
        throw new Error('Confirm that the UPI/Card payment was received before completing billing.');
      }
      const tenderTotal = tenderList.reduce((sum, t) => sum + t.amount, 0);
      if (!Number.isFinite(tenderTotal) || tenderTotal + 0.001 < totals.grand) {
        throw new Error(`Amount received must cover ${inr(totals.grand)}.`);
      }
      if (paymentMode === 'SPLIT' && tenderList.some(t => t.mode !== 'CASH') &&
          tenderList.filter(t => t.mode !== 'CASH').reduce((a, t) => a + t.amount, 0) > totals.grand) {
        throw new Error('UPI/Card portion cannot exceed the invoice total.');
      }
      const invoiceRequest = {
        customerId: customerId ? Number(customerId) : null,
        customerName: customer?.name || 'Walk-in Customer',
        customerGstin: customer?.gstin || '',
        customerAddress: customer?.billingAddress || '',
        placeOfSupplyStateCode: placeOfSupply || business?.stateCode || '',
        invoiceDate: new Date().toISOString().slice(0, 10),
        dueDate: null,
        notes: `POS checkout · Shift ${shift.id}`,
        items: cart.map(line => ({
          productId: line.product.product.id,
          description: line.product.product.name,
          hsnSac: line.product.product.hsnSac || '',
          quantity: Number(line.quantity),
          unit: line.product.product.unit,
          unitPrice: Number(line.product.product.salePrice),
          discount: 0,
          discountPercent: Number(line.discountPercent),
          taxRate: Number(line.product.product.taxRate),
        })),
      };
      const result = await api<{ invoiceId: number; invoiceNumber: string; grandTotal: number; amountPaid: number; changeDue: number; paymentStatus: string; replayed: boolean }>(
        biz('/pos/checkout'), { method: 'POST', body: { requestKey: checkoutKey, shiftId: shift.id, invoice: invoiceRequest, tenders: tenderList } });
      setNotice(`Invoice ${result.invoiceNumber} completed. Change due ${inr(result.changeDue)}.`);
      setCart([]); setSplitCash(''); setSplitCashReceived(''); setSplitDigital(''); setDigitalConfirmed(false);
      setCashReceived(''); setDigitalReference(''); setSplitDigitalReference('');
      setCheckoutKey(createCheckoutKey());
      setCompletedInvoice({ id: result.invoiceId, number: result.invoiceNumber, total: result.grandTotal });
    } catch (e) {
      setError(errorMessage(e));
    } finally { setBusy(false); }
  };


  useEffect(() => {
    if (!shift) { setCashSummary(null); return; }
    let alive = true;
    const loadSummary = async () => {
      try { const data = await api<ShiftCashSummary>(biz(`/pos/shifts/${shift.id}/cash-summary`)); if (alive) setCashSummary(data); }
      catch (e) { if (alive) setError(errorMessage(e)); }
    };
    void loadSummary();
    const timer = window.setInterval(() => { void loadSummary(); }, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [shift?.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === 'F2') { event.preventDefault(); document.getElementById('pos-product-search')?.focus(); }
      if (event.key === 'F3') { event.preventDefault(); document.getElementById('pos-customer')?.focus(); }
      if (event.key === 'F4') { event.preventDefault(); void checkout(); }
      if (event.key === 'Escape') { setSearch(''); setCategory('all'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [checkout]);

  if (loading) return <Spinner label="Loading POS workspace..." />;

  return <div className="space-y-4 pb-6 text-slate-800">
    <div className="-mx-1 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-slate-950 to-slate-800 px-5 py-4 text-white shadow-sm sm:mx-0 sm:px-6">
      <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-lg font-bold">DO</div><div><div className="text-lg font-semibold tracking-tight">DigitalOffice <span className="font-normal text-blue-200">POS</span></div><div className="text-xs text-slate-300">{business?.name || 'Retail billing workspace'}{business?.gstin ? ` · GSTIN ${business.gstin}` : ''}</div></div></div>
      <div className="flex items-center gap-4 text-right"><div className="hidden sm:block"><div className="text-sm font-semibold">{clock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div><div className="text-xs text-slate-300">{clock.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</div></div><div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-left"><div className="text-[10px] uppercase tracking-wider text-slate-300">Cashier status</div><div className="flex items-center gap-2 text-sm font-medium"><span className={`h-2 w-2 rounded-full ${shift ? 'bg-emerald-400' : 'bg-amber-300'}`} />{shift ? 'Shift open' : 'Shift closed'}</div></div></div>
    </div>

    {error && <Alert>{error}</Alert>}
    {notice && <Alert kind="info">{notice}</Alert>}
    {completedInvoice && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-2xl text-emerald-700">✓</div>
        <h2 className="mt-3 text-center text-xl font-bold text-slate-900">Payment completed</h2>
        <p className="mt-1 text-center text-sm text-slate-500">Invoice {completedInvoice.number} · {inr(completedInvoice.total)}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button className="w-full" onClick={() => { const id = completedInvoice.id; setCompletedInvoice(null); navigate(`/app/invoices/${id}?print=1&returnTo=pos-billing`); }}>Print Bill</Button>
          <Button className="w-full" variant="secondary" onClick={() => setCompletedInvoice(null)}>Ignore</Button>
        </div>
      </div>
    </div>}

    {!terminals.length ? <Card title="Set up your first POS terminal"><p className="mb-3 text-sm text-slate-600">{isManager ? 'Create a counter to start cashier shifts.' : 'Ask your business owner or admin to create a POS terminal.'}</p>{isManager && <Button onClick={createTerminal} loading={busy}>Create Main Counter</Button>}</Card> : <>
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(180px,1fr)_minmax(180px,1fr)_auto] sm:items-end sm:p-4">
        <Field label="POS terminal"><select className={inputCls} value={terminalId} onChange={e => setTerminalId(e.target.value)}>{terminals.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
        {shift ? <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3"><div className="flex flex-wrap items-end justify-between gap-2"><div><Badge tone="green" dot>Shift open</Badge><div className="mt-1 text-xs text-emerald-800">Opening cash {inr(shift.openingCash)}</div></div><div className="flex items-end gap-2"><Field label="Actual cash counted"><input className={`${inputCls} w-36`} type="number" min="0" step="0.01" placeholder="Counted cash" value={closingCash} onChange={e => setClosingCash(e.target.value)} aria-label="Actual cash counted"/></Field><Button variant="secondary" onClick={closeShift} loading={busy} disabled={closingCash === '' || !cashSummary}>Close shift</Button></div></div>{cashSummary ? <div className="grid grid-cols-2 gap-2 text-xs text-emerald-950 sm:grid-cols-3"><div>Cash sales <b className="block">{inr(cashSummary.cashSales)}</b></div><div>UPI sales <b className="block">{inr(cashSummary.upiSales)}</b></div><div>Card sales <b className="block">{inr(cashSummary.cardSales)}</b></div><div>Total sales <b className="block">{inr(cashSummary.totalSales)}</b></div><div>Change given <b className="block">{inr(cashSummary.changeGiven)}</b></div><div className="col-span-2 rounded-lg bg-white/70 p-2 sm:col-span-1">Expected drawer cash <b className="block text-base">{inr(cashSummary.expectedClosingCash)}</b></div></div> : <div className="text-xs text-emerald-800">Loading shift sales summary…</div>}</div> : <Field label="Opening cash"><input className={inputCls} type="number" min="0" step="0.01" value={openingCash} onChange={e => setOpeningCash(e.target.value)} /></Field>}
        {!shift && <Button onClick={openShift} loading={busy} disabled={!terminalId}>Open cashier shift</Button>}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4">
        <section className="min-w-0">
          <div className={`${panel} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className={smallLabel}>Add products to bill</div>
                <h2 className="mt-1 text-lg font-semibold">Scan barcode or search item</h2>
              </div>
              <span className="text-xs text-slate-400">Shortcut: F2 to search</span>
            </div>
            <div className="mt-4">
              <BarcodeScanBar lookupPath={code => biz(`/products/lookup?code=${encodeURIComponent(code)}`)} onProduct={add}/>
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">⌕</span>
              <input
                id="pos-product-search"
                autoComplete="off"
                className={`${inputCls} min-h-12 pl-9 text-base`}
                placeholder="Type product name, SKU or barcode and select a match..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                disabled={!shift}
              />
            </div>
            {search.trim() && (
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {searchMatches.length ? searchMatches.map(p => (
                  <button
                    key={p.product.id}
                    type="button"
                    onClick={() => add(p)}
                    disabled={!p.product.service && Number(p.stock) <= 0}
                    className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-b-0 hover:bg-indigo-50/60 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-800">{p.product.name}</span>
                      <span className="mt-0.5 block text-xs text-slate-400">
                        {p.product.sku || 'No SKU'}{p.product.barcode ? ` · ${p.product.barcode}` : ''}
                        {!p.product.service ? ` · ${num(p.stock, 2)} in stock` : ' · Service'}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-bold tabular-nums text-slate-900">{inr(p.product.salePrice)}</span>
                      <span className="text-xs font-semibold text-indigo-600">Add to bill +</span>
                    </span>
                  </button>
                )) : (
                  <div className="px-4 py-5 text-center text-sm text-slate-500">No matching active product found.</div>
                )}
              </div>
            )}
            {!shift && <p className="mt-3 text-xs text-amber-700">Open the cashier shift to start scanning and billing.</p>}
          </div>
        </section>

        <aside className={`${panel} flex min-w-0 flex-col`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4"><div><div className={smallLabel}>Current transaction</div><h2 className="mt-1 text-base font-semibold">Billing cart <span className="text-sm font-normal text-slate-400">({cart.length})</span></h2></div><button type="button" onClick={() => { setCart([]); }} disabled={!cart.length} className="text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-40">Clear cart</button></div>
          <div className="border-b border-slate-100 p-4"><div className="mb-2 flex items-center justify-between"><label htmlFor="pos-customer" className="text-xs font-semibold text-slate-600">Customer</label><span className="text-[11px] text-slate-400">GST-aware billing</span></div><select id="pos-customer" className={inputCls} value={customerId} onChange={e => setCustomerId(e.target.value)} disabled={!shift}><option value="">Walk-in customer</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}</select></div>
          <div className="min-h-28 flex-1 space-y-3 overflow-y-auto p-4 xl:min-h-0">
            {cart.map((line, i) => <div key={line.product.product.id} className="rounded-xl border border-slate-100 p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="line-clamp-2 text-sm font-semibold">{line.product.product.name}</div><div className="mt-0.5 text-xs text-slate-400">{inr(line.product.product.salePrice)} / {line.product.product.unit}</div></div><button type="button" onClick={() => setCart(items => items.filter(x => x.product.product.id !== line.product.product.id))} className="text-xs font-medium text-rose-600">Remove</button></div><div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Quantity</div>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                    <button type="button" aria-label={`Decrease ${line.product.product.name} quantity`}
                      onClick={() => {
                        const next = Math.max(0, Number(line.quantity) - 1);
                        if (next <= 0) setCart(items => items.filter(x => x.product.product.id !== line.product.product.id));
                        else patch(line.product.product.id, { quantity: String(next) });
                      }}
                      className="grid h-10 w-10 place-items-center text-lg font-semibold text-slate-700 hover:bg-slate-100">−</button>
                    <span className="min-w-12 px-2 text-center text-sm font-bold tabular-nums">{line.quantity}</span>
                    <button type="button" aria-label={`Increase ${line.product.product.name} quantity`}
                      onClick={() => patch(line.product.product.id, { quantity: String(Number(line.quantity) + 1) })}
                      className="grid h-10 w-10 place-items-center text-lg font-semibold text-indigo-700 hover:bg-indigo-50">+</button>
                  </div>
                </div>
                <div className="w-24">
                  <Field label="Discount %"><input className={inputCls} type="number" min="0" max="100" step="0.01" value={line.discountPercent} onChange={e => patch(line.product.product.id, { discountPercent: e.target.value })}/></Field>
                </div>
              </div><div className="mt-2 text-right text-sm font-bold tabular-nums">{inr(lineCalcs[i]?.total ?? 0)}</div></div>)}
            {!cart.length && <div className="flex h-full min-h-32 flex-col items-center justify-center text-center"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-50 text-2xl text-slate-300">▤</span><p className="mt-3 text-sm font-semibold text-slate-600">Your cart is empty</p><p className="mt-1 text-xs text-slate-400">Scan a barcode or search for an item above to start this bill.</p></div>}
          </div>
          <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 p-4">
            <div className="space-y-2 text-sm"><div className="flex justify-between text-slate-500"><span>Items · {num(itemCount, 3)}</span><span>{inr(totals.subtotal)}</span></div><div className="flex justify-between text-slate-500"><span>Discount</span><span>− {inr(totals.discount)}</span></div>{intra ? <><div className="flex justify-between text-slate-500"><span>CGST</span><span>{inr(totals.cgst)}</span></div><div className="flex justify-between text-slate-500"><span>SGST</span><span>{inr(totals.sgst)}</span></div></> : <div className="flex justify-between text-slate-500"><span>IGST</span><span>{inr(totals.igst)}</span></div>}<div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900"><span>Grand total</span><span className="tabular-nums">{inr(totals.grand)}</span></div></div>
            <div><div className="mb-2 text-xs font-semibold text-slate-600">Payment method preview</div><div className="grid grid-cols-4 gap-1.5">{(['CASH','UPI','CARD','SPLIT'] as PaymentMode[]).map(mode => <button key={mode} type="button" onClick={() => { setPaymentMode(mode); setDigitalConfirmed(false); }} className={`min-h-9 rounded-lg border px-1 text-[11px] font-semibold ${paymentMode === mode ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>{mode === 'CASH' ? 'Cash' : mode === 'UPI' ? 'UPI' : mode === 'CARD' ? 'Card' : 'Split'}</button>)}</div></div>
            {paymentMode === 'CASH' && (
              <div className="space-y-2 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Cash to collect</div>
                <div className="text-xl font-bold tabular-nums text-emerald-800">{inr(totals.grand)}</div>
                <Field label="Cash received">
                  <input className={inputCls} type="number" min={totals.grand} step="0.01"
                    value={cashReceived} onChange={e => setCashReceived(e.target.value)}
                    placeholder={inr(totals.grand)} disabled={!cart.length} />
                </Field>
                <div className="flex items-center justify-between text-sm text-emerald-800">
                  <span>Change to return</span>
                  <b className="tabular-nums">{inr(Math.max(0, Number(cashReceived || totals.grand) - totals.grand))}</b>
                </div>
                <div className="text-[11px] text-emerald-700">Leave blank for exact cash. Change is calculated by the server at checkout.</div>
              </div>
            )}
            {(paymentMode === 'UPI' || paymentMode === 'CARD') && (
              <div className="space-y-2">
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">Collect exactly <b>{inr(totals.grand)}</b> using {paymentMode}.</div>
                <Field label={`${paymentMode} transaction reference (optional)`}>
                  <input className={inputCls} maxLength={100} value={digitalReference}
                    onChange={e => setDigitalReference(e.target.value)} placeholder="UTR / transaction ID / card slip reference" disabled={!cart.length} />
                </Field>
                <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <input type="checkbox" checked={digitalConfirmed} onChange={e => setDigitalConfirmed(e.target.checked)} disabled={!cart.length}/>
                  <span>I confirm the {paymentMode} payment has been received. Cashier confirmation only; no gateway is connected.</span>
                </label>
              </div>
            )}
            {paymentMode === 'SPLIT' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Cash portion"><input className={inputCls} type="number" min="0" step="0.01" value={splitCash} onChange={e => setSplitCash(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field>
                  <Field label="Digital portion"><input className={inputCls} type="number" min="0" step="0.01" value={splitDigital} onChange={e => setSplitDigital(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field>
                </div>
                {Number(splitCash) > 0 && <>
                  <Field label="Cash received">
                    <input className={inputCls} type="number" min={Number(splitCash || 0)} step="0.01"
                      value={splitCashReceived} onChange={e => setSplitCashReceived(e.target.value)}
                      placeholder={inr(Number(splitCash || 0))} disabled={!cart.length} />
                  </Field>
                  <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    <span>Change to return</span>
                    <b className="tabular-nums">{inr(Math.max(0, Number(splitCashReceived === '' ? splitCash : splitCashReceived) - Number(splitCash || 0)))}</b>
                  </div>
                </>}
                <Field label="Digital method"><select className={inputCls} value={splitDigitalMode} onChange={e => setSplitDigitalMode(e.target.value as 'UPI' | 'CARD')} disabled={!cart.length}><option value="UPI">UPI</option><option value="CARD">Card</option></select></Field>
                <Field label="Digital transaction reference (optional)">
                  <input className={inputCls} maxLength={100} value={splitDigitalReference}
                    onChange={e => setSplitDigitalReference(e.target.value)} placeholder="UTR / transaction ID / card slip reference" disabled={!cart.length || Number(splitDigital) <= 0} />
                </Field>
                <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <input type="checkbox" checked={digitalConfirmed} onChange={e => setDigitalConfirmed(e.target.checked)} disabled={!cart.length || Number(splitDigital) <= 0}/>
                  <span>I confirm the digital portion has been received. Cashier confirmation only.</span>
                </label>
                <div className="text-xs text-slate-500">Remaining: {inr(Math.max(0, totals.grand - Number(splitCash || 0) - Number(splitDigital || 0)))}</div>
              </div>
            )}
            <Button className="w-full !min-h-12 !rounded-xl" onClick={checkout} loading={busy}
              disabled={!shift || !cart.length || busy || (paymentMode === 'SPLIT' ? (Math.abs(Number(splitCash || 0) + Number(splitDigital || 0) - totals.grand) > 0.01 || (Number(splitDigital || 0) > 0 && !digitalConfirmed)) : ((paymentMode === 'UPI' || paymentMode === 'CARD') && !digitalConfirmed))}>
              {busy ? 'Processing transaction...' : `Complete payment · ${inr(totals.grand)}`}
            </Button>
            <p className="text-center text-[10px] leading-4 text-slate-400">Invoice, tender records and stock deduction are committed together. UPI/Card are recorded as manually confirmed payments; no payment gateway is connected.</p>
          </div>
        </aside>
      </div>
    </>}
  </div>;
}

