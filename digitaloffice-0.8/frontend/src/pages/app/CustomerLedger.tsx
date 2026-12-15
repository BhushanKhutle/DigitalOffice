import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../../components/icons';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, SkeletonRows, StatCard, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets } from '../../lib/exporting';
import { displayDate, inr, isoDate } from '../../lib/format';
import { mailtoLink, whatsappLink } from '../../lib/share';
import { stateName } from '../../lib/states';
import type { CustomerLedger as Ledger, LedgerType } from '../../lib/types';

const TYPE: Record<LedgerType, { label: string; tone: 'indigo' | 'amber' | 'green' }> = {
  INVOICE: { label: 'Invoice', tone: 'indigo' },
  CREDIT_NOTE: { label: 'Credit note', tone: 'amber' },
  PAYMENT: { label: 'Payment', tone: 'green' },
};

/** Start of the Indian financial year (1 April) for a date. */
function fyStart(d = new Date()): string {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-04-01`;
}

const money = (v: number) => Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Customer statement of account: invoices, credit notes and payments with a running balance. */
export default function CustomerLedger() {
  const { id } = useParams();
  const { business } = useBusiness();
  const biz = useBizPath();
  const [from, setFrom] = useState(fyStart());
  const [to, setTo] = useState(isoDate());
  const [data, setData] = useState<Ledger | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!business || !id) return;
    setError('');
    setData(null);
    let cancelled = false;
    api<Ledger>(biz(`/customers/${id}/ledger?from=${from}&to=${to}`))
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(errorMessage(e)); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, id, from, to]);

  const c = data?.customer;
  const period = `${displayDate(from)} to ${displayDate(to)}`;

  const exportXlsx = () => {
    if (!data) return;
    exportSheets(`statement_${c?.name ?? 'customer'}_${from}_${to}`.replace(/[^\w.-]+/g, '_'), [{
      name: 'Statement',
      rows: [
        { Date: displayDate(from), Type: 'Opening balance', Reference: '', Details: '', Debit: null, Credit: null, Balance: Number(data.opening) },
        ...data.lines.map((l) => ({
          Date: displayDate(l.date), Type: TYPE[l.type].label, Reference: l.reference, Details: l.details ?? '',
          Debit: Number(l.debit) || null, Credit: Number(l.credit) || null, Balance: Number(l.balance),
        })),
        { Date: displayDate(to), Type: 'Closing balance', Reference: '', Details: '', Debit: Number(data.totalDebit), Credit: Number(data.totalCredit), Balance: Number(data.closing) },
      ],
    }]);
  };

  const shareText = data && c
    ? `Dear ${c.name},\n\nYour account statement with ${business?.name ?? 'us'} for ${period}:\n`
      + `Opening balance: ${inr(data.opening)}\nBilled: ${inr(data.totalDebit)}\nReceived / credited: ${inr(data.totalCredit)}\n`
      + `Balance due: ${inr(data.closing)}\n\nPlease contact us for any query.\n${business?.name ?? ''}`
    : '';
  const wa = c ? whatsappLink(c.phone, shareText) : null;
  const mail = c ? mailtoLink(c.email, `Statement of account - ${business?.name ?? ''}`, shareText) : null;

  return (
    <>
      <div className="no-print mb-4">
        <Link to="/app/customers" className="text-sm text-indigo-600 hover:underline">&larr; All customers</Link>
      </div>
      <PageHeader
        title={c ? `Statement: ${c.name}` : 'Customer statement'}
        subtitle="Invoices, credit notes and payments with a running balance. Cancelled documents are not included."
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="ledger-from">From</label>
            <input id="ledger-from" type="date" className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:w-auto sm:text-sm" value={from} max={to}
              onChange={(e) => e.target.value && setFrom(e.target.value)} />
            <label className="sr-only" htmlFor="ledger-to">To</label>
            <input id="ledger-to" type="date" className="min-h-11 w-full rounded-md border border-slate-300 px-3 py-2 text-base sm:w-auto sm:text-sm" value={to} min={from}
              onChange={(e) => e.target.value && setTo(e.target.value)} />
            <Button variant="secondary" onClick={exportXlsx} disabled={!data}>Export Excel</Button>
            <Button variant="secondary" onClick={() => window.print()} disabled={!data}>Print / Save PDF</Button>
          </div>
        }
      />
      {error && <Alert>{error}</Alert>}

      <div className="no-print grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Opening balance" icon="wallet" loading={!data && !error} value={inr(data?.opening)} sub={`on ${displayDate(from)}`} />
        <StatCard label="Billed" icon="invoice" loading={!data && !error} value={inr(data?.totalDebit)} sub="invoices in the period" />
        <StatCard label="Received & credited" icon="check" tone="green" loading={!data && !error} value={inr(data?.totalCredit)} sub="payments + credit notes" />
        <StatCard label="Closing balance" icon="rupee" tone={Number(data?.closing ?? 0) > 0 ? 'amber' : 'green'} loading={!data && !error}
          value={inr(data?.closing)} sub={data ? `Outstanding today: ${inr(data.outstanding)}` : undefined} />
      </div>

      {data && c && (wa || mail) && (
        <div className="no-print mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500">Share balance:</span>
          {wa && <a href={wa} target="_blank" rel="noreferrer" className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700">WhatsApp</a>}
          {mail && <a href={mail} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">Email</a>}
        </div>
      )}

      {/* Printable statement */}
      <div className="print-area mt-6">
        <div className="hidden print:block">
          <div className="mb-4 flex items-start justify-between gap-6 border-b border-slate-300 pb-3 text-sm">
            <div>
              <div className="text-lg font-bold">{business?.legalName || business?.name}</div>
              {business?.addressLine1 && <div>{[business.addressLine1, business.addressLine2, business.city, business.pincode].filter(Boolean).join(', ')}</div>}
              {business?.gstin && <div className="font-semibold">GSTIN: {business.gstin}</div>}
            </div>
            <div className="text-right">
              <div className="text-lg font-bold">Statement of Account</div>
              <div>{period}</div>
            </div>
          </div>
          {c && (
            <div className="mb-4 text-sm">
              <div className="text-xs uppercase text-slate-500">Customer</div>
              <div className="font-semibold">{c.name}</div>
              {c.billingAddress && <div>{c.billingAddress}</div>}
              {c.gstin && <div>GSTIN: {c.gstin}</div>}
              {c.stateCode && <div>{stateName(c.stateCode)}</div>}
            </div>
          )}
        </div>

        <Card title={data ? `${data.lines.length} entries` : 'Entries'}>
          {data && data.lines.length === 0 && Number(data.opening) === 0 ? (
            <EmptyState icon="invoice" title="No transactions in this period"
              text="Invoices, credit notes and payments for this customer will appear here. Walk-in invoices without a selected customer are not included." />
          ) : (
            <div className="-m-5 touch-pan-x overscroll-x-contain overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead className="sticky top-0 bg-white">
                  <tr><Th>Date</Th><Th>Type</Th><Th>Reference</Th><Th>Details</Th><Th right>Debit</Th><Th right>Credit</Th><Th right>Balance</Th></tr>
                </thead>
                <tbody>
                  {!data && !error && <SkeletonRows cols={7} />}
                  {data && (
                    <tr className="bg-slate-50 font-medium">
                      <Td className="whitespace-nowrap">{displayDate(data.from)}</Td>
                      <Td>Opening balance</Td><Td /><Td /><Td right /><Td right />
                      <Td right>{money(data.opening)}</Td>
                    </tr>
                  )}
                  {data?.lines.map((l, i) => (
                    <tr key={`${l.type}-${l.documentId}-${i}`} className="hover:bg-slate-50">
                      <Td className="whitespace-nowrap">{displayDate(l.date)}</Td>
                      <Td><Badge tone={TYPE[l.type].tone}>{TYPE[l.type].label}</Badge></Td>
                      <Td className="whitespace-nowrap">
                        <Link to={`/app/invoices/${l.documentId}`} className="font-medium text-indigo-700 hover:underline">{l.reference}</Link>
                      </Td>
                      <Td className="text-slate-600">{l.details}</Td>
                      <Td right>{Number(l.debit) ? money(l.debit) : ''}</Td>
                      <Td right>{Number(l.credit) ? money(l.credit) : ''}</Td>
                      <Td right className="font-medium">{money(l.balance)}</Td>
                    </tr>
                  ))}
                  {data && (
                    <tr className="bg-slate-50 font-semibold">
                      <Td className="whitespace-nowrap">{displayDate(data.to)}</Td>
                      <Td>Closing balance</Td><Td /><Td />
                      <Td right>{money(data.totalDebit)}</Td>
                      <Td right>{money(data.totalCredit)}</Td>
                      <Td right>{money(data.closing)}</Td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        {data && (
          <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500">
            <Icon name="info" className="mt-0.5 h-3.5 w-3.5" />
            Debit = billed to the customer, Credit = payments received and credit notes. A positive balance is the amount the customer owes.
          </p>
        )}
      </div>
    </>
  );
}
