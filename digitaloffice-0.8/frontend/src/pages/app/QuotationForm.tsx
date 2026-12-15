import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { blankLine, LineItemsEditor, linesFromItems, TaxTotals, toItemRequests, useLineCalcs, type EditLine } from '../../components/LineItemsEditor';
import { Alert, Button, Card, Field, inputCls, PageHeader, Spinner } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { isoDate } from '../../lib/format';
import { STATES } from '../../lib/states';
import type { Customer, ProductView, Quotation } from '../../lib/types';

/** Create (/app/quotations/new) or edit (/app/quotations/:id/edit) a quotation. */
export default function QuotationForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { business } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<ProductView[]>([]);
  const [loaded, setLoaded] = useState(!isEdit);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [pos, setPos] = useState('');
  const [quotationDate, setQuotationDate] = useState(isoDate());
  const [validUntil, setValidUntil] = useState(isoDate(new Date(Date.now() + 15 * 86400000)));
  const [notes, setNotes] = useState('Prices are valid until the date shown. Delivery within 7 days of order confirmation.');
  const [lines, setLines] = useState<EditLine[]>([blankLine()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!business) return;
    api<Customer[]>(biz('/customers')).then(setCustomers).catch(() => undefined);
    api<ProductView[]>(biz('/products')).then(setProducts).catch(() => undefined);
    if (isEdit) {
      api<Quotation>(biz(`/quotations/${id}`)).then((qt) => {
        setCustomerId(qt.customerId ? String(qt.customerId) : '');
        setCustomerName(qt.customerName);
        setCustomerGstin(qt.customerGstin ?? '');
        setCustomerAddress(qt.customerAddress ?? '');
        setPos(qt.placeOfSupplyStateCode);
        setQuotationDate(qt.quotationDate);
        setValidUntil(qt.validUntil ?? '');
        setNotes(qt.notes ?? '');
        setLines(linesFromItems(qt.items));
        setLoaded(true);
      }).catch((e) => setError(errorMessage(e)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, id]);

  const customer = customers.find((c) => String(c.id) === customerId);
  const effectivePos = pos || customer?.stateCode || business?.stateCode || '';
  const intra = effectivePos === business?.stateCode;
  const { calcs, totals } = useLineCalcs(lines, intra);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body = {
      customerId: customerId ? Number(customerId) : null,
      customerName: customer ? customer.name : customerName,
      customerGstin: customer ? '' : customerGstin,
      customerAddress: customer ? '' : customerAddress,
      placeOfSupplyStateCode: effectivePos,
      quotationDate,
      validUntil: validUntil || null,
      notes,
      items: toItemRequests(lines),
    };
    try {
      const saved = await api<Quotation>(biz(isEdit ? `/quotations/${id}` : '/quotations'), { method: isEdit ? 'PUT' : 'POST', body });
      navigate(`/app/quotations/${saved.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) return error ? <Alert>{error}</Alert> : <Spinner />;

  return (
    <>
      <PageHeader title={isEdit ? 'Edit quotation' : 'New quotation'} subtitle="GST is calculated from the place of supply, exactly as on invoices." />
      {error && <Alert>{error}</Alert>}
      {!business?.stateCode && <Alert>Set your business state in Business Profile first.</Alert>}
      <form onSubmit={submit} className="space-y-6">
        <Card title="Customer">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="Customer">
              <select className={inputCls} value={customerId} onChange={(e) => { setCustomerId(e.target.value); setPos(''); }}>
                <option value="">One-time customer</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            {!customer && (
              <>
                <Field label="Customer name *"><input className={inputCls} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required /></Field>
                <Field label="Customer GSTIN"><input className={inputCls} value={customerGstin} maxLength={15} onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())} /></Field>
                <div className="md:col-span-3"><Field label="Address"><input className={inputCls} value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} /></Field></div>
              </>
            )}
            <Field label="Place of supply" hint={intra ? 'Intra-state: CGST + SGST' : 'Inter-state: IGST'}>
              <select className={inputCls} value={effectivePos} onChange={(e) => setPos(e.target.value)}>
                {STATES.map((s) => <option key={s.code} value={s.code}>{s.code} - {s.name}</option>)}
              </select>
            </Field>
            <Field label="Quotation date"><input className={inputCls} type="date" value={quotationDate} onChange={(e) => setQuotationDate(e.target.value)} required /></Field>
            <Field label="Valid until"><input className={inputCls} type="date" value={validUntil} min={quotationDate} onChange={(e) => setValidUntil(e.target.value)} /></Field>
          </div>
        </Card>

        <Card title="Items">
          <LineItemsEditor lines={lines} setLines={setLines} products={products} calcs={calcs} showStock
            scanPath={(c) => biz(`/products/lookup?code=${encodeURIComponent(c)}`)} />
          <p className="mt-2 text-xs text-slate-500">Stock is shown for information. A quotation can include items you will order in; stock is checked when it is converted to an invoice.</p>
          <div className="mt-4 flex flex-col gap-4 md:flex-row md:justify-between">
            <div className="md:w-1/2">
              <Field label="Terms / notes"><textarea className={inputCls} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            </div>
            <TaxTotals totals={totals} intra={intra} />
          </div>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => navigate(isEdit ? `/app/quotations/${id}` : '/app/quotations')}>Cancel</Button>
          <Button type="submit" disabled={busy || !business?.stateCode}>{busy ? 'Saving...' : 'Save quotation'}</Button>
        </div>
      </form>
    </>
  );
}
