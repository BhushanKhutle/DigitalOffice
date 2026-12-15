import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { blankLine, LineItemsEditor, TaxTotals, toItemRequests, useLineCalcs, type EditLine } from '../../components/LineItemsEditor';
import { Alert, Button, Card, Field, inputCls, PageHeader } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { isoDate } from '../../lib/format';
import { stateName } from '../../lib/states';
import type { ProductView, Purchase, SupplierView } from '../../lib/types';

export default function PurchaseForm() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState<SupplierView[]>([]);
  const [products, setProducts] = useState<ProductView[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [billNo, setBillNo] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(isoDate());
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<EditLine[]>([blankLine()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!business) return;
    api<SupplierView[]>(biz('/suppliers')).then(setSuppliers).catch(() => undefined);
    api<ProductView[]>(biz('/products')).then(setProducts).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id]);

  const supplier = suppliers.find((s) => String(s.supplier.id) === supplierId)?.supplier;
  const intra = !supplier?.stateCode || supplier.stateCode === business?.stateCode;
  const { calcs, totals } = useLineCalcs(lines, intra);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const p = await api<Purchase>(biz('/purchases'), {
        method: 'POST',
        body: { supplierId: Number(supplierId), supplierInvoiceNumber: billNo, purchaseDate, notes, items: toItemRequests(lines) },
      });
      navigate(`/app/purchases/${p.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Record purchase" subtitle="Enter the supplier's bill. Product lines are added to stock and update the latest purchase price." />
      {error && <Alert>{error}</Alert>}
      {suppliers.length === 0 && (
        <Alert kind="info">No suppliers yet. <Link to="/app/suppliers" className="underline">Add a supplier</Link> first.</Alert>
      )}
      <form onSubmit={submit} className="space-y-6">
        <Card title="Bill details">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Supplier *" hint={supplier ? `${stateName(supplier.stateCode || business?.stateCode)} - ${intra ? 'CGST + SGST' : 'IGST'}` : undefined}>
              <select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                <option value="">Select supplier</option>
                {suppliers.map((s) => <option key={s.supplier.id} value={s.supplier.id}>{s.supplier.name}</option>)}
              </select>
            </Field>
            <Field label="Supplier bill / invoice no."><input className={inputCls} value={billNo} onChange={(e) => setBillNo(e.target.value)} maxLength={50} /></Field>
            <Field label="Bill date"><input className={inputCls} type="date" value={purchaseDate} max={isoDate()} onChange={(e) => setPurchaseDate(e.target.value)} required /></Field>
          </div>
        </Card>
        <Card title="Items (rates excluding GST)">
          <LineItemsEditor lines={lines} setLines={setLines} products={products} calcs={calcs} priceFrom="purchasePrice"
            scanPath={(c) => biz(`/products/lookup?code=${encodeURIComponent(c)}`)} />
          <div className="mt-4 flex flex-col gap-4 md:flex-row md:justify-between">
            <div className="md:w-1/2"><Field label="Notes"><textarea className={inputCls} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field></div>
            <TaxTotals totals={totals} intra={intra} />
          </div>
        </Card>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => navigate('/app/purchases')}>Cancel</Button>
          <Button type="submit" disabled={busy || !supplierId}>{busy ? 'Saving...' : 'Save purchase'}</Button>
        </div>
      </form>
    </>
  );
}
