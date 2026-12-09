import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Card, Field, inputCls, PageHeader, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { displayDate, inr, isoDate, num } from '../../lib/format';
import { GST_RATES } from '../../lib/states';
import type { Product, ProductView, StockMovement } from '../../lib/types';

interface ProductForm {
  name: string; sku: string; barcode: string; hsnSac: string; unit: string;
  salePrice: string; purchasePrice: string; taxRate: string; lowStockThreshold: string;
  service: boolean; openingStock: string;
}
const emptyProduct: ProductForm = {
  name: '', sku: '', barcode: '', hsnSac: '', unit: 'NOS', salePrice: '', purchasePrice: '',
  taxRate: '18', lowStockThreshold: '0', service: false, openingStock: '',
};

export default function Products() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const [list, setList] = useState<ProductView[]>([]);
  const [form, setForm] = useState<ProductForm>(emptyProduct);
  const [editId, setEditId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  const [history, setHistory] = useState<StockMovement[]>([]);
  const [move, setMove] = useState({ type: 'IN', quantity: '', note: '', movementDate: isoDate() });
  const [q, setQ] = useState('');

  const load = () => api<ProductView[]>(biz('/products')).then(setList).catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    if (business) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const loadHistory = (p: Product) => {
    setSelected(p);
    api<StockMovement[]>(biz(`/products/${p.id}/movements`)).then(setHistory).catch((e) => setError(errorMessage(e)));
  };

  const set = (k: keyof ProductForm) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const body = {
      ...form,
      salePrice: Number(form.salePrice || 0),
      purchasePrice: Number(form.purchasePrice || 0),
      taxRate: Number(form.taxRate),
      lowStockThreshold: Number(form.lowStockThreshold || 0),
      openingStock: form.openingStock ? Number(form.openingStock) : null,
    };
    try {
      if (editId) await api(biz(`/products/${editId}`), { method: 'PUT', body });
      else await api(biz('/products'), { method: 'POST', body });
      setForm(emptyProduct);
      setEditId(null);
      setShowForm(false);
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const edit = (p: Product) => {
    setEditId(p.id);
    setShowForm(true);
    setForm({
      name: p.name, sku: p.sku ?? '', barcode: p.barcode ?? '', hsnSac: p.hsnSac ?? '', unit: p.unit,
      salePrice: String(p.salePrice), purchasePrice: String(p.purchasePrice), taxRate: String(Number(p.taxRate)),
      lowStockThreshold: String(p.lowStockThreshold), service: p.service, openingStock: '',
    });
  };

  const recordMove = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError('');
    try {
      await api(biz('/stock-movements'), {
        method: 'POST',
        body: { productId: selected.id, type: move.type, quantity: Number(move.quantity), note: move.note, movementDate: move.movementDate },
      });
      setMove((m) => ({ ...m, quantity: '', note: '' }));
      load();
      loadHistory(selected);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const filtered = list.filter((p) => `${p.product.name} ${p.product.sku ?? ''} ${p.product.barcode ?? ''}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader
        title="Products & Stock"
        subtitle="Stock is kept as a ledger of movements - balances are always calculated, never typed in."
        actions={<Button onClick={() => { setShowForm((s) => !s); setEditId(null); setForm(emptyProduct); }}>{showForm ? 'Close' : 'Add product'}</Button>}
      />
      {error && <Alert>{error}</Alert>}

      {showForm && (
        <form onSubmit={submit} className="mb-6">
          <Card title={editId ? 'Edit product' : 'New product'}>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="md:col-span-2"><Field label="Name *"><input className={inputCls} value={form.name} onChange={set('name')} required /></Field></div>
              <Field label="SKU"><input className={inputCls} value={form.sku} onChange={set('sku')} /></Field>
              <Field label="Barcode"><input className={inputCls} value={form.barcode} onChange={set('barcode')} /></Field>
              <Field label="HSN / SAC"><input className={inputCls} value={form.hsnSac} onChange={set('hsnSac')} inputMode="numeric" /></Field>
              <Field label="Unit"><input className={inputCls} value={form.unit} onChange={set('unit')} placeholder="NOS, KG, LTR, BOX" /></Field>
              <Field label="Sale price (excl. GST) *"><input className={inputCls} type="number" step="0.01" min="0" value={form.salePrice} onChange={set('salePrice')} required /></Field>
              <Field label="Purchase price"><input className={inputCls} type="number" step="0.01" min="0" value={form.purchasePrice} onChange={set('purchasePrice')} /></Field>
              <Field label="GST rate %">
                <select className={inputCls} value={form.taxRate} onChange={set('taxRate')}>
                  {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                </select>
              </Field>
              <Field label="Low-stock alert at"><input className={inputCls} type="number" step="0.001" min="0" value={form.lowStockThreshold} onChange={set('lowStockThreshold')} /></Field>
              {!editId && !form.service && (
                <Field label="Opening stock"><input className={inputCls} type="number" step="0.001" min="0" value={form.openingStock} onChange={set('openingStock')} /></Field>
              )}
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input type="checkbox" checked={form.service} onChange={(e) => setForm((f) => ({ ...f, service: e.target.checked }))} />
                This is a service (no stock)
              </label>
            </div>
            <div className="mt-4 flex justify-end"><Button type="submit">{editId ? 'Save product' : 'Create product'}</Button></div>
          </Card>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" title={`${list.length} products`} actions={
          <input className="rounded-md border border-slate-300 px-2 py-1 text-sm" placeholder="Search name / SKU / barcode" value={q} onChange={(e) => setQ(e.target.value)} />
        }>
          <div className="-m-5 overflow-x-auto">
            <table className="w-full">
              <thead><tr><Th>Product</Th><Th right>Price</Th><Th right>GST</Th><Th right>Stock</Th><Th /></tr></thead>
              <tbody>
                {filtered.map(({ product: p, stock, lowStock }) => (
                  <tr key={p.id} className={`cursor-pointer hover:bg-slate-50 ${selected?.id === p.id ? 'bg-indigo-50' : ''}`} onClick={() => loadHistory(p)}>
                    <Td>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-slate-400">{[p.sku, p.hsnSac && `HSN ${p.hsnSac}`].filter(Boolean).join(' · ')}</div>
                    </Td>
                    <Td right>{inr(p.salePrice)}</Td>
                    <Td right>{Number(p.taxRate)}%</Td>
                    <Td right>
                      {p.service ? <Badge>Service</Badge> : (
                        <span className={lowStock ? 'font-semibold text-rose-600' : ''}>{num(stock, 3)} {p.unit}</span>
                      )}
                      {lowStock && <div><Badge tone="red">Low</Badge></div>}
                    </Td>
                    <Td right>
                      <button className="text-xs text-indigo-600 hover:underline" onClick={(e) => { e.stopPropagation(); edit(p); }}>Edit</button>
                    </Td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><Td className="text-slate-400">No products yet.</Td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-2" title={selected ? `Stock: ${selected.name}` : 'Stock movement'}>
          {!selected ? (
            <p className="text-sm text-slate-500">Select a product to record stock in/out and see its history.</p>
          ) : selected.service ? (
            <p className="text-sm text-slate-500">Services do not carry stock.</p>
          ) : (
            <>
              <form onSubmit={recordMove} className="grid grid-cols-2 gap-3">
                <Field label="Type">
                  <select className={inputCls} value={move.type} onChange={(e) => setMove((m) => ({ ...m, type: e.target.value }))}>
                    <option value="IN">Stock inward</option>
                    <option value="OUT">Stock outward</option>
                    <option value="ADJUSTMENT">Adjustment (+/-)</option>
                    <option value="OPENING">Opening</option>
                  </select>
                </Field>
                <Field label={move.type === 'ADJUSTMENT' ? 'Qty (use - to reduce)' : 'Quantity'}>
                  <input className={inputCls} type="number" step="0.001" value={move.quantity} onChange={(e) => setMove((m) => ({ ...m, quantity: e.target.value }))} required />
                </Field>
                <Field label="Date"><input className={inputCls} type="date" value={move.movementDate} onChange={(e) => setMove((m) => ({ ...m, movementDate: e.target.value }))} /></Field>
                <Field label="Note"><input className={inputCls} value={move.note} onChange={(e) => setMove((m) => ({ ...m, note: e.target.value }))} /></Field>
                <div className="col-span-2 flex justify-end"><Button type="submit">Record</Button></div>
              </form>
              <div className="mt-4 max-h-80 overflow-y-auto border-t border-slate-100 pt-3">
                <table className="w-full">
                  <tbody>
                    {history.map((m) => (
                      <tr key={m.id}>
                        <Td className="whitespace-nowrap text-xs">{displayDate(m.movementDate)}</Td>
                        <Td className="text-xs">{m.movementType}<div className="text-slate-400">{m.note}</div></Td>
                        <Td right className={Number(m.quantity) < 0 ? 'text-rose-600' : 'text-emerald-700'}>
                          {Number(m.quantity) > 0 ? '+' : ''}{num(m.quantity, 3)}
                        </Td>
                      </tr>
                    ))}
                    {history.length === 0 && <tr><Td className="text-xs text-slate-400">No movements.</Td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
