import { useEffect, useMemo, useState } from 'react';
import { BarcodeScanBar } from '../../components/BarcodeScanBar';
import { Alert, Badge, Button, Card, Field, inputCls, Spinner } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { calcLinePct, calcTotals } from '../../lib/gst';
import { inr, num } from '../../lib/format';
import type { Customer, ProductView } from '../../lib/types';

interface Terminal { id: number; code: string; name: string; active: boolean }
interface Shift { id: number; terminalId: number; openedBy: number; openedAt: string; openingCash: number; status: 'OPEN' | 'CLOSED' }
interface ShiftCashSummary { openingCash: number; cashSales: number; upiSales: number; cardSales: number; totalSales: number; expectedClosingCash: number }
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
  const [amountReceived, setAmountReceived] = useState('');
  const [splitCash, setSplitCash] = useState('');
  const [splitDigital, setSplitDigital] = useState('');
  const [checkoutKey, setCheckoutKey] = useState(() => createCheckoutKey());
  const [clock, setClock] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
    if (!terminalId || !business) { setShift(null); return; }
    api<Record<string, unknown>>(biz(`/pos/shifts/active?terminalId=${terminalId}`))
      .then(s => setShift(s.id ? s as unknown as Shift : null)).catch(e => setError(errorMessage(e)));
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [terminalId, business?.id]);
  useEffect(() => { const timer = window.setInterval(() => setClock(new Date()), 30_000); return () => window.clearInterval(timer); }, []);

  const customer = customers.find(c => String(c.id) === customerId);
  const placeOfSupply = customer?.stateCode || business?.stateCode || '';
  const intra = placeOfSupply === (business?.stateCode || '');
  const categories = useMemo(() => {
    const ids = [...new Set(products.filter(p => p.product.active).map(p => p.product.categoryId).filter((x): x is number => x !== undefined))].sort((a,b) => a-b);
    return ids.map(id => ({ id: String(id), label: `Category ${id}` }));
  }, [products]);
  const visible = useMemo(() => products.filter(({ product: p }) => {
    const matchesSearch = `${p.name} ${p.sku ?? ''} ${p.barcode ?? ''}`.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === 'all' || category === 'services' || String(p.categoryId ?? '') === category;
    return p.active && matchesSearch && matchesCategory;
  }), [products, search, category]);
  const lineCalcs = useMemo(() => cart.map(l => calcLinePct(Number(l.quantity), Number(l.product.product.salePrice), Number(l.discountPercent), Number(l.product.product.taxRate), intra)), [cart, intra]);
  const totals = calcTotals(lineCalcs);
  const change = Math.max(0, Number(amountReceived || 0) - totals.grand);
  const itemCount = cart.reduce((sum, line) => sum + Math.max(0, Number(line.quantity) || 0), 0);

  const add = (pv: ProductView) => {
    if (!pv.product.service && Number(pv.stock) <= 0) { setError(`${pv.product.name} is out of stock.`); return; }
    setError(''); setNotice('');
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
    try { await api(biz(`/pos/shifts/${shift.id}/close`), { method: 'POST', body: { actualCash: Number(closingCash || 0), notes: null } }); setShift(null); setClosingCash(''); setCashSummary(null); setCart([]); setAmountReceived(''); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  const checkout = async () => {
    if (!shift || !cart.length || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const tenderList = paymentMode === 'SPLIT'
        ? [
            ...(Number(splitCash) > 0 ? [{ amount: Number(splitCash), mode: 'CASH', reference: '' }] : []),
            ...(Number(splitDigital) > 0 ? [{ amount: Number(splitDigital), mode: 'UPI', reference: '' }] : []),
          ]
        : [{ amount: paymentMode === 'CASH' ? Number(amountReceived || 0) : Number(amountReceived || 0),
             mode: paymentMode, reference: '' }];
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
      setCart([]); setAmountReceived(''); setSplitCash(''); setSplitDigital('');
      setCheckoutKey(createCheckoutKey());
      window.location.assign(`/app/invoices/${result.invoiceId}`);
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

    {!terminals.length ? <Card title="Set up your first POS terminal"><p className="mb-3 text-sm text-slate-600">{isManager ? 'Create a counter to start cashier shifts.' : 'Ask your business owner or admin to create a POS terminal.'}</p>{isManager && <Button onClick={createTerminal} loading={busy}>Create Main Counter</Button>}</Card> : <>
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(180px,1fr)_minmax(180px,1fr)_auto] sm:items-end sm:p-4">
        <Field label="POS terminal"><select className={inputCls} value={terminalId} onChange={e => setTerminalId(e.target.value)}>{terminals.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
        {shift ? <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3"><div className="flex flex-wrap items-end justify-between gap-2"><div><Badge tone="green" dot>Shift open</Badge><div className="mt-1 text-xs text-emerald-800">Opening cash {inr(shift.openingCash)}</div></div><div className="flex items-end gap-2"><Field label="Actual cash counted"><input className={`${inputCls} w-36`} type="number" min="0" step="0.01" placeholder="Counted cash" value={closingCash} onChange={e => setClosingCash(e.target.value)} aria-label="Actual cash counted"/></Field><Button variant="secondary" onClick={closeShift} loading={busy} disabled={closingCash === '' || !cashSummary}>Close shift</Button></div></div>{cashSummary ? <div className="grid grid-cols-2 gap-2 text-xs text-emerald-950 sm:grid-cols-3"><div>Cash sales <b className="block">{inr(cashSummary.cashSales)}</b></div><div>UPI sales <b className="block">{inr(cashSummary.upiSales)}</b></div><div>Card sales <b className="block">{inr(cashSummary.cardSales)}</b></div><div>Total sales <b className="block">{inr(cashSummary.totalSales)}</b></div><div className="col-span-2 rounded-lg bg-white/70 p-2 sm:col-span-1">Expected drawer cash <b className="block text-base">{inr(cashSummary.expectedClosingCash)}</b></div></div> : <div className="text-xs text-emerald-800">Loading shift sales summary…</div>}</div> : <Field label="Opening cash"><input className={inputCls} type="number" min="0" step="0.01" value={openingCash} onChange={e => setOpeningCash(e.target.value)} /></Field>}
        {!shift && <Button onClick={openShift} loading={busy} disabled={!terminalId}>Open cashier shift</Button>}
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[190px_minmax(0,1fr)_minmax(350px,410px)]">
        <aside className={`${panel} h-fit p-3`}>
          <div className="px-2 pb-3 pt-1"><div className={smallLabel}>Browse</div><h2 className="mt-1 text-base font-semibold">Categories</h2></div>
          <div className="space-y-1">
            <button type="button" onClick={() => setCategory('all')} className={`flex min-h-10 w-full items-center justify-between rounded-xl px-3 text-left text-sm font-medium ${category === 'all' ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-100' : 'text-slate-600 hover:bg-slate-50'}`}><span>All products</span><span className="text-xs text-slate-400">{products.filter(p => p.product.active).length}</span></button>
            {categories.map(c => <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={`flex min-h-10 w-full items-center justify-between rounded-xl px-3 text-left text-sm ${category === c.id ? 'bg-blue-50 font-semibold text-blue-700 ring-1 ring-blue-100' : 'text-slate-600 hover:bg-slate-50'}`}><span>{c.label}</span><span className="text-xs text-slate-400">{products.filter(p => p.product.active && String(p.product.categoryId ?? '') === c.id).length}</span></button>)}
            <button type="button" onClick={() => setCategory('services')} className={`flex min-h-10 w-full items-center rounded-xl px-3 text-left text-sm ${category === 'services' ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>Services</button>
          </div>
          <div className="mt-5 rounded-xl bg-slate-50 p-3"><div className={smallLabel}>Quick keys</div><div className="mt-2 space-y-2 text-xs text-slate-600"><div className="flex justify-between"><span>Product search</span><kbd className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">F2</kbd></div><div className="flex justify-between"><span>Customer</span><kbd className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">F3</kbd></div><div className="flex justify-between"><span>Checkout notice</span><kbd className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">F4</kbd></div><div className="flex justify-between"><span>Clear filters</span><kbd className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">Esc</kbd></div></div></div>
        </aside>

        <section className="min-w-0 space-y-3">
          <div className={`${panel} p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2"><div><div className={smallLabel}>Product catalogue</div><h2 className="mt-1 text-lg font-semibold">Find products</h2></div><Badge tone="indigo">{visible.length} available</Badge></div>
            <div className="mt-3"><BarcodeScanBar lookupPath={code => biz(`/products/lookup?code=${encodeURIComponent(code)}`)} onProduct={add}/></div>
            <div className="relative mt-3"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">⌕</span><input id="pos-product-search" className={`${inputCls} pl-9`} placeholder="Search product name, SKU or barcode..." value={search} onChange={e => setSearch(e.target.value)}/></div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {visible.filter(p => category !== 'services' || p.product.service).map(p => <button key={p.product.id} type="button" onClick={() => add(p)} disabled={!p.product.service && Number(p.stock) <= 0} className="group flex min-h-[158px] flex-col rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-[0_2px_8px_rgba(15,23,42,0.03)] transition hover:border-blue-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 sm:p-4">
              <div className="flex w-full items-start justify-between gap-2"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-lg text-blue-700">{p.product.service ? '◇' : '▦'}</span>{p.product.service ? <Badge tone="indigo">Service</Badge> : <Badge tone={p.stock <= p.product.lowStockThreshold ? 'amber' : 'green'}>{num(p.stock, 2)} in stock</Badge>}</div>
              <div className="mt-3 line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-800">{p.product.name}</div>
              <div className="mt-auto flex items-end justify-between gap-2 pt-3"><div><div className="text-base font-bold tabular-nums text-slate-900">{inr(p.product.salePrice)}</div><div className="text-[11px] text-slate-400">per {p.product.unit}</div></div><span className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white group-hover:bg-blue-700">+ Add</span></div>
            </button>)}
            {!visible.length && <div className={`${panel} col-span-full p-8 text-center text-sm text-slate-500`}>No matching active products. Try another search or category.</div>}
          </div>
        </section>

        <aside className={`${panel} flex min-w-0 flex-col xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4"><div><div className={smallLabel}>Current transaction</div><h2 className="mt-1 text-base font-semibold">Billing cart <span className="text-sm font-normal text-slate-400">({cart.length})</span></h2></div><button type="button" onClick={() => { setCart([]); setAmountReceived(''); }} disabled={!cart.length} className="text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-40">Clear cart</button></div>
          <div className="border-b border-slate-100 p-4"><div className="mb-2 flex items-center justify-between"><label htmlFor="pos-customer" className="text-xs font-semibold text-slate-600">Customer</label><span className="text-[11px] text-slate-400">GST-aware billing</span></div><select id="pos-customer" className={inputCls} value={customerId} onChange={e => setCustomerId(e.target.value)} disabled={!shift}><option value="">Walk-in customer</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}</select></div>
          <div className="min-h-28 flex-1 space-y-3 overflow-y-auto p-4 xl:min-h-0">
            {cart.map((line, i) => <div key={line.product.product.id} className="rounded-xl border border-slate-100 p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="line-clamp-2 text-sm font-semibold">{line.product.product.name}</div><div className="mt-0.5 text-xs text-slate-400">{inr(line.product.product.salePrice)} / {line.product.product.unit}</div></div><button type="button" onClick={() => setCart(items => items.filter(x => x.product.product.id !== line.product.product.id))} className="text-xs font-medium text-rose-600">Remove</button></div><div className="mt-3 grid grid-cols-[1fr_90px] items-end gap-2"><Field label="Quantity"><input className={inputCls} type="number" min="0.001" step="0.001" value={line.quantity} onChange={e => patch(line.product.product.id, { quantity: e.target.value })}/></Field><Field label="Discount %"><input className={inputCls} type="number" min="0" max="100" step="0.01" value={line.discountPercent} onChange={e => patch(line.product.product.id, { discountPercent: e.target.value })}/></Field></div><div className="mt-2 text-right text-sm font-bold tabular-nums">{inr(lineCalcs[i]?.total ?? 0)}</div></div>)}
            {!cart.length && <div className="flex h-full min-h-32 flex-col items-center justify-center text-center"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-50 text-2xl text-slate-300">▤</span><p className="mt-3 text-sm font-semibold text-slate-600">Your cart is empty</p><p className="mt-1 text-xs text-slate-400">Scan a barcode or add products to begin.</p></div>}
          </div>
          <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 p-4">
            <div className="space-y-2 text-sm"><div className="flex justify-between text-slate-500"><span>Items · {num(itemCount, 3)}</span><span>{inr(totals.subtotal)}</span></div><div className="flex justify-between text-slate-500"><span>Discount</span><span>− {inr(totals.discount)}</span></div>{intra ? <><div className="flex justify-between text-slate-500"><span>CGST</span><span>{inr(totals.cgst)}</span></div><div className="flex justify-between text-slate-500"><span>SGST</span><span>{inr(totals.sgst)}</span></div></> : <div className="flex justify-between text-slate-500"><span>IGST</span><span>{inr(totals.igst)}</span></div>}<div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900"><span>Grand total</span><span className="tabular-nums">{inr(totals.grand)}</span></div></div>
            <div><div className="mb-2 text-xs font-semibold text-slate-600">Payment method preview</div><div className="grid grid-cols-4 gap-1.5">{(['CASH','UPI','CARD','SPLIT'] as PaymentMode[]).map(mode => <button key={mode} type="button" onClick={() => setPaymentMode(mode)} className={`min-h-9 rounded-lg border px-1 text-[11px] font-semibold ${paymentMode === mode ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>{mode === 'CASH' ? 'Cash' : mode === 'UPI' ? 'UPI' : mode === 'CARD' ? 'Card' : 'Split'}</button>)}</div></div>
            {paymentMode === 'SPLIT' ? (
              <div className="grid grid-cols-2 gap-2">
                <Field label="Cash tender"><input className={inputCls} type="number" min="0" step="0.01" value={splitCash} onChange={e => setSplitCash(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field>
                <Field label="UPI tender"><input className={inputCls} type="number" min="0" step="0.01" value={splitDigital} onChange={e => setSplitDigital(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2"><Field label={paymentMode === 'CASH' ? 'Cash received' : `${paymentMode} amount`}><input className={inputCls} type="number" min="0" step="0.01" value={amountReceived} onChange={e => setAmountReceived(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field><div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2"><div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Change due (cash)</div><div className="mt-1 text-lg font-bold tabular-nums text-emerald-800">{paymentMode === 'CASH' ? inr(change) : inr(0)}</div></div></div>
            )}
            <Button className="w-full !min-h-12 !rounded-xl" onClick={checkout} loading={busy}
              disabled={!shift || !cart.length || busy || (paymentMode === 'SPLIT' ? (Number(splitCash || 0) + Number(splitDigital || 0) < totals.grand) : Number(amountReceived || 0) < totals.grand)}>
              {busy ? 'Processing transaction...' : `Complete payment · ${inr(totals.grand)}`}
            </Button>
            <p className="text-center text-[10px] leading-4 text-slate-400">Invoice, tender records and stock deduction are committed together. UPI/Card are recorded as manually confirmed payments; no payment gateway is connected.</p>
          </div>
        </aside>
      </div>
    </>}
  </div>;
}

