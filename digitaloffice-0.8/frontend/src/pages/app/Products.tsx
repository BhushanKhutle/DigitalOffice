import { useEffect, useState, type FormEvent } from 'react';
import { ImportDialog, type ImportColumn } from '../../components/ImportDialog';
import { Pager, usePaged } from '../../components/Pager';
import { useDialogs } from '../../components/Dialog';
import { useToast } from '../../components/Toast';
import { Alert, Badge, Button, Card, EmptyState, Field, inputCls, PageHeader, SkeletonRows, Td, Th } from '../../components/ui';
import { api, ApiError, errorMessage } from '../../lib/api';
import { fetchAllPages } from '../../lib/pagination';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { displayDate, inr, isoDate, num } from '../../lib/format';
import { GST_RATES } from '../../lib/states';
import type { Product, ProductCategory, ProductView, StockMovement } from '../../lib/types';

const PRODUCT_IMPORT_COLUMNS: ImportColumn[] = [
  { key: 'name', label: 'Name', aliases: ['product', 'productname', 'item', 'itemname'], required: true, example: 'LED Bulb 9W' },
  { key: 'sku', label: 'SKU', aliases: ['code', 'itemcode', 'productcode'], example: 'LED-9W' },
  { key: 'barcode', label: 'Barcode', aliases: ['ean', 'upc'], example: '8901234567890' },
  { key: 'category', label: 'Category', aliases: ['group', 'itemgroup'], example: 'Lighting' },
  { key: 'hsnSac', label: 'HSN/SAC', aliases: ['hsn', 'sac', 'hsncode'], example: '8539' },
  { key: 'unit', label: 'Unit', aliases: ['uom', 'units'], example: 'NOS' },
  { key: 'salePrice', label: 'Sale price', aliases: ['price', 'rate', 'sellingprice', 'mrp', 'saleprice'], required: true, type: 'number', example: 120 },
  { key: 'purchasePrice', label: 'Purchase price', aliases: ['cost', 'costprice', 'buyprice'], type: 'number', example: 85 },
  { key: 'taxRate', label: 'GST %', aliases: ['gst', 'gstrate', 'tax', 'taxrate', 'gst%'], required: true, type: 'number', example: 12 },
  { key: 'openingStock', label: 'Stock qty', aliases: ['openingstock', 'stock', 'qty', 'quantity', 'openingqty', 'closingstock', 'stockqty', 'currentstock'], type: 'number', example: 200 },
  { key: 'lowStockThreshold', label: 'Low-stock level', aliases: ['reorderlevel', 'minstock', 'lowstock'], type: 'number', example: 20 },
  { key: 'service', label: 'Service (Yes/No)', aliases: ['service', 'isservice'], type: 'boolean', example: 'No' },
];

interface ProductForm {
  name: string; sku: string; barcode: string; hsnSac: string; unit: string;
  salePrice: string; purchasePrice: string; taxRate: string; lowStockThreshold: string;
  service: boolean; openingStock: string; categoryId: string;
}
const emptyProduct: ProductForm = {
  name: '', sku: '', barcode: '', hsnSac: '', unit: 'NOS', salePrice: '', purchasePrice: '',
  taxRate: '18', lowStockThreshold: '0', service: false, openingStock: '', categoryId: '',
};

export default function Products() {
  const { business, isManager, isOwner, canViewFinancials } = useBusiness();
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
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [catFilter, setCatFilter] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [importing, setImporting] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const dialogs = useDialogs();
  const toast = useToast();

  const load = () => fetchAllPages<ProductView>(biz('/products/page')).then(setList).catch((e) => setError(errorMessage(e))).finally(() => setLoaded(true));
  const loadCategories = () => api<ProductCategory[]>(biz('/product-categories')).then(setCategories).catch(() => undefined);
  useEffect(() => {
    if (!business) return;
    load();
    loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const addCategory = async () => {
    const name = await dialogs.prompt({ title: 'New category', label: 'Category name', placeholder: 'e.g. Lighting', maxLength: 100, confirmLabel: 'Add category' });
    if (!name) return;
    try {
      const c = await api<ProductCategory>(biz('/product-categories'), { method: 'POST', body: { name } });
      await loadCategories();
      setForm((f) => ({ ...f, categoryId: String(c.id) }));
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const catName = (id?: number) => categories.find((c) => c.id === id)?.name ?? '';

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
      categoryId: form.categoryId ? Number(form.categoryId) : null,
    };
    setSaving(true);
    try {
      if (editId) await api(biz(`/products/${editId}`), { method: 'PUT', body });
      else await api(biz('/products'), { method: 'POST', body });
      toast.success(editId ? `${form.name} updated` : `${form.name} added`);
      setForm(emptyProduct);
      setEditId(null);
      setShowForm(false);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const edit = (p: Product) => {
    setEditId(p.id);
    setShowForm(true);
    setForm({
      name: p.name, sku: p.sku ?? '', barcode: p.barcode ?? '', hsnSac: p.hsnSac ?? '', unit: p.unit,
      salePrice: String(p.salePrice), purchasePrice: p.purchasePrice != null ? String(p.purchasePrice) : '', taxRate: String(Number(p.taxRate)),
      lowStockThreshold: String(p.lowStockThreshold), service: p.service, openingStock: '',
      categoryId: p.categoryId ? String(p.categoryId) : '',
    });
  };

  const recordMove = async (e: FormEvent, overrideReason?: string) => {
    e.preventDefault();
    if (!selected) return;
    setError('');
    try {
      await api(biz('/stock-movements'), {
        method: 'POST',
        body: {
          productId: selected.id, type: move.type, quantity: Number(move.quantity), note: move.note,
          movementDate: move.movementDate, overrideReason: overrideReason ?? null,
        },
      });
      setMove((m) => ({ ...m, quantity: '', note: '' }));
      toast.success(overrideReason ? 'Stock recorded with owner override' : 'Stock movement recorded');
      load();
      loadHistory(selected);
    } catch (err) {
      // 409 = would make stock negative. Owners may override with a mandatory reason.
      if (err instanceof ApiError && err.status === 409 && isOwner && !overrideReason) {
        const reason = await dialogs.prompt({
          title: 'Stock would go below zero',
          message: <><p>{err.message}</p><p className="mt-2">As the owner you can allow it. The reason is saved in the stock history and the audit log.</p></>,
          label: 'Reason for the override',
          placeholder: 'e.g. physical count found items missing',
          minLength: 5,
          confirmLabel: 'Allow negative stock',
          danger: true,
        });
        if (reason) return recordMove(e, reason);
        setError(err.message);
        return;
      }
      setError(errorMessage(err));
    }
  };

  const filtered = list.filter((p) =>
    `${p.product.name} ${p.product.sku ?? ''} ${p.product.barcode ?? ''}`.toLowerCase().includes(q.toLowerCase()) &&
    (!catFilter || String(p.product.categoryId ?? '') === catFilter) &&
    (!lowOnly || p.lowStock));
  const paged = usePaged(filtered);

  const exportXlsx = () => exportSheets(`products_${isoDate()}`, [{
    name: 'Products',
    rows: filtered.map(({ product: p, stock }) => ({
      SKU: p.sku ?? '', Name: p.name, Category: catName(p.categoryId), Barcode: p.barcode ?? '', 'HSN/SAC': p.hsnSac ?? '',
      Unit: p.unit, 'Sale price': Number(p.salePrice),
      ...(canViewFinancials ? { 'Purchase price': Number(p.purchasePrice ?? 0) } : {}),
      'GST %': Number(p.taxRate),
      Stock: p.service ? '' : Number(stock), 'Low-stock level': Number(p.lowStockThreshold), Service: p.service ? 'Yes' : 'No',
    })),
  }]);

  return (
    <>
      <PageHeader
        title="Products & Stock"
        subtitle="Stock is kept as a ledger of movements - balances are always calculated, never typed in."
        actions={
          <>
            {isManager && <Button variant="secondary" onClick={() => setImporting(true)}>Import Excel</Button>}
            <Button variant="secondary" onClick={exportXlsx} disabled={!filtered.length}>Export Excel</Button>
            <Button onClick={() => { setShowForm((s) => !s); setEditId(null); setForm(emptyProduct); }}>{showForm ? 'Close' : 'Add product'}</Button>
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      {importing && (
        <ImportDialog
          title="Import products"
          columns={PRODUCT_IMPORT_COLUMNS}
          endpoint={biz('/products/import')}
          templateName="products-import-template"
          stockColumn="openingStock"
          onClose={() => setImporting(false)}
          onDone={() => { load(); loadCategories(); }}
        />
      )}

      {showForm && (
        <form onSubmit={submit} className="mb-6">
          <Card title={editId ? 'Edit product' : 'New product'}>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="md:col-span-2"><Field label="Name *"><input className={inputCls} value={form.name} onChange={set('name')} required /></Field></div>
              <Field label="Category">
                <div className="flex gap-1">
                  <select className={inputCls} value={form.categoryId} onChange={set('categoryId')}>
                    <option value="">None</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <Button variant="secondary" onClick={addCategory} title="Add category">+</Button>
                </div>
              </Field>
              <Field label="SKU"><input className={inputCls} value={form.sku} onChange={set('sku')} /></Field>
              <Field label="Barcode"><input className={inputCls} value={form.barcode} onChange={set('barcode')} /></Field>
              <Field label="HSN / SAC"><input className={inputCls} value={form.hsnSac} onChange={set('hsnSac')} inputMode="numeric" /></Field>
              <Field label="Unit"><input className={inputCls} value={form.unit} onChange={set('unit')} placeholder="NOS, KG, LTR, BOX" /></Field>
              <Field label="Sale price (excl. GST) *"><input className={inputCls} type="number" step="0.01" min="0" value={form.salePrice} onChange={set('salePrice')} required /></Field>
              {canViewFinancials && (
                <Field label="Purchase price"><input className={inputCls} type="number" step="0.01" min="0" value={form.purchasePrice} onChange={set('purchasePrice')} /></Field>
              )}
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
            <div className="mt-4 flex justify-end"><Button type="submit" loading={saving}>{editId ? 'Save product' : 'Create product'}</Button></div>
          </Card>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" title={`${filtered.length} of ${list.length} products`} actions={
          <div className="flex flex-wrap items-center gap-2">
            <select className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:w-auto sm:text-sm" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label="Category filter">
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock</label>
            <input className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:w-auto sm:text-sm" placeholder="Search name / SKU / barcode" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        }>
          <div className="-m-5 touch-pan-x overscroll-x-contain overflow-x-auto">
            <table className="w-full min-w-[620px]">
              <thead className="sticky top-0 bg-white"><tr><Th>Product</Th><Th right>Price</Th><Th right>GST</Th><Th right>Stock</Th><Th /></tr></thead>
              <tbody>
                {!loaded && <SkeletonRows cols={5} />}
                {paged.slice.map(({ product: p, stock, lowStock }) => (
                  <tr key={p.id} className={`cursor-pointer hover:bg-slate-50 ${selected?.id === p.id ? 'bg-indigo-50' : ''}`} onClick={() => loadHistory(p)}>
                    <Td>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-slate-400">{[p.sku, catName(p.categoryId), p.hsnSac && `HSN ${p.hsnSac}`].filter(Boolean).join(' · ')}</div>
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
                {loaded && filtered.length === 0 && (
                  <tr><td colSpan={5}>
                    {list.length === 0 ? (
                      <EmptyState icon="box" title="No products yet" text="Add products one by one or import them from Excel. Stock is kept as a ledger of movements."
                        action={<Button onClick={() => { setShowForm(true); setEditId(null); setForm(emptyProduct); }}>Add product</Button>} />
                    ) : <p className="px-3 py-6 text-center text-sm text-slate-400">No products match these filters.</p>}
                  </td></tr>
                )}
              </tbody>
            </table>
            <Pager {...paged} />
          </div>
        </Card>

        <Card className="lg:col-span-2" title={selected ? `Stock: ${selected.name}` : 'Stock movement'}>
          {!selected ? (
            <p className="text-sm text-slate-500">Select a product to record stock in/out and see its history.</p>
          ) : selected.service ? (
            <p className="text-sm text-slate-500">Services do not carry stock.</p>
          ) : (
            <>
              <form onSubmit={(e) => recordMove(e)} className="grid grid-cols-2 gap-3">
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
                <table className="w-full min-w-[620px]">
                  <tbody>
                    {history.map((m) => (
                      <tr key={m.id}>
                        <Td className="whitespace-nowrap text-xs">{displayDate(m.movementDate)}</Td>
                        <Td className="text-xs">
                          {m.movementType}
                          <div className="text-slate-400">{m.note}</div>
                          {m.overrideReason && <div className="font-medium text-amber-700">Owner override: {m.overrideReason}</div>}
                        </Td>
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
