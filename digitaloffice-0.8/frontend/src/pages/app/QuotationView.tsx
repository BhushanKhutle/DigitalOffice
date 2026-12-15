import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { TaxDocumentPrint } from '../../components/TaxDocumentPrint';
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { inr } from '../../lib/format';
import type { Quotation, QuotationStatus } from '../../lib/types';
import { effectiveStatus, quotationTone } from './Quotations';

export default function QuotationView() {
  const { id } = useParams();
  const { business } = useBusiness();
  const biz = useBizPath();
  const navigate = useNavigate();
  const [qt, setQt] = useState<Quotation | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!business || !id) return;
    api<Quotation>(biz(`/quotations/${id}`)).then(setQt).catch((e) => setError(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, business?.id]);

  const setStatus = async (status: QuotationStatus) => {
    setError('');
    setBusy(true);
    try {
      setQt(await api<Quotation>(biz(`/quotations/${id}/status`), { method: 'POST', body: { status } }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const convert = async () => {
    if (!confirm('Create a tax invoice from this quotation? Stock will be reduced for product lines.')) return;
    setError('');
    setBusy(true);
    try {
      const r = await api<{ invoiceId: number; invoiceNumber: string }>(biz(`/quotations/${id}/convert`), { method: 'POST' });
      navigate(`/app/invoices/${r.invoiceId}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  if (!qt) return error ? <Alert>{error}</Alert> : <Spinner />;
  const st = effectiveStatus(qt);
  const editable = qt.status === 'DRAFT' || qt.status === 'SENT';

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/app/quotations" className="text-sm text-indigo-600 hover:underline">&larr; All quotations</Link>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => window.print()}>Print / Save PDF</Button>
          {editable && <Button variant="secondary" onClick={() => navigate(`/app/quotations/${qt.id}/edit`)}>Edit</Button>}
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="grid min-w-0 gap-4 xl:gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 overflow-x-auto">
          <TaxDocumentPrint
            business={business}
            title="Quotation"
            number={qt.quotationNumber}
            date={qt.quotationDate}
            extraDates={[['Valid until', qt.validUntil]]}
            partyLabel="Quotation for"
            partyName={qt.customerName}
            partyAddress={qt.customerAddress}
            partyGstin={qt.customerGstin}
            placeOfSupply={qt.placeOfSupplyStateCode}
            intra={qt.supplyType === 'INTRA'}
            items={qt.items}
            totals={{
              subtotal: qt.subtotal, discount: qt.discountTotal, taxable: qt.taxableTotal, cgst: qt.cgstTotal,
              sgst: qt.sgstTotal, igst: qt.igstTotal, roundOff: qt.roundOff, grand: qt.grandTotal,
            }}
            notes={qt.notes}
            watermark={st === 'EXPIRED' || st === 'REJECTED' ? st : undefined}
            status={st === 'EXPIRED' || st === 'REJECTED' ? st : undefined}
          />
        </div>
        <div className="no-print space-y-6">
          <Card title="Status">
            <div className="mb-4 flex items-center justify-between text-sm">
              <span>Current</span><Badge tone={quotationTone(st)}>{st}</Badge>
            </div>
            <div className="mb-4 flex justify-between text-sm font-medium"><span>Total</span><span>{inr(qt.grandTotal)}</span></div>
            {qt.status === 'CONVERTED' && qt.convertedInvoiceId ? (
              <Link to={`/app/invoices/${qt.convertedInvoiceId}`} className="text-sm text-indigo-600 hover:underline">View invoice &rarr;</Link>
            ) : (
              <div className="grid gap-2">
                {qt.status === 'DRAFT' && <Button variant="secondary" disabled={busy} onClick={() => setStatus('SENT')}>Mark as sent</Button>}
                {(qt.status === 'DRAFT' || qt.status === 'SENT') && (
                  <>
                    <Button variant="secondary" disabled={busy} onClick={() => setStatus('ACCEPTED')}>Mark as accepted</Button>
                    <Button variant="secondary" disabled={busy} onClick={() => setStatus('REJECTED')}>Mark as rejected</Button>
                  </>
                )}
                {qt.status === 'REJECTED' && <Button variant="secondary" disabled={busy} onClick={() => setStatus('SENT')}>Reopen</Button>}
                {qt.status === 'ACCEPTED' && (
                  <>
                    <Button disabled={busy} onClick={convert}>Convert to tax invoice</Button>
                    <Button variant="ghost" disabled={busy} onClick={() => setStatus('SENT')}>Undo acceptance</Button>
                  </>
                )}
              </div>
            )}
          </Card>
          <Link to="/app/business#layout" className="block text-xs text-indigo-600 hover:underline">Change logo / quotation layout</Link>
          <Card title="Tip">
            <p className="text-sm text-slate-600">
              Use <b>Print / Save PDF</b> to send the quotation. Converting copies every line to a new invoice dated today
              with the next invoice number; the quotation is then locked.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
