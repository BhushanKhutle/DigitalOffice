import { useEffect, useState } from 'react';
import { Alert, Button, Card, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { exportSheets, type Row } from '../../lib/exporting';
import { displayDate, firstOfMonth, inr, isoDate, num } from '../../lib/format';
import { B2CL_LIMIT, buildGstr1, type Gstr1Data } from '../../lib/gstr1';

type Tab = 'gst' | 'gstr1' | 'receivables' | 'payables' | 'stock' | 'monthly' | 'profit';
const TABS: { id: Tab; label: string }[] = [
  { id: 'gst', label: 'GST summary' },
  { id: 'gstr1', label: 'GSTR-1 export' },
  { id: 'receivables', label: 'Receivables' },
  { id: 'payables', label: 'Payables' },
  { id: 'stock', label: 'Stock valuation' },
  { id: 'monthly', label: 'Monthly trend' },
  { id: 'profit', label: 'Profit & Loss' },
];

type Num = number | string;
interface ProfitReport {
  from: string; to: string;
  totals: { revenue: Num; purchases: Num; expenses: Num; profit: Num };
  monthly: { month: string; revenue: Num; purchases: Num; expenses: Num; profit: Num }[];
}
interface GstSummary {
  from: string; to: string;
  output: { taxable: Num; cgst: Num; sgst: Num; igst: Num; invoices: Num; creditNotes: Num };
  input: { taxable: Num; cgst: Num; sgst: Num; igst: Num; purchases: Num };
  outputByRate: { rate: Num; taxable: Num; tax: Num }[];
  hsnSummary: { hsnSac: string; rate: Num; quantity: Num; taxable: Num; cgst: Num; sgst: Num; igst: Num }[];
}

const n = (v: Num | null | undefined) => Number(v ?? 0);

export default function Reports() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const [tab, setTab] = useState<Tab>('gst');
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(isoDate());
  // Data is stored together with the tab it belongs to, so a tab never renders another tab's data
  // (previously the first render after switching tabs passed the GST object to a table and crashed the page).
  const [loaded, setLoaded] = useState<{ tab: Tab; data: unknown } | null>(null);
  const data = loaded?.tab === tab ? loaded.data : null;
  const [error, setError] = useState('');

  useEffect(() => {
    if (!business) return;
    setError('');
    const path = {
      gst: `/reports/gst-summary?from=${from}&to=${to}`,
      gstr1: `/reports/gstr1?from=${from}&to=${to}`,
      receivables: '/reports/receivables',
      payables: '/reports/payables',
      stock: '/reports/stock-valuation',
      monthly: '/reports/monthly',
      profit: `/reports/profit?from=${from}&to=${to}`,
    }[tab];
    let cancelled = false;
    const requestedTab = tab;
    api<unknown>(biz(path))
      .then((d) => { if (!cancelled) setLoaded({ tab: requestedTab, data: d }); })
      .catch((e) => { if (!cancelled) setError(errorMessage(e)); });
    return () => {
      cancelled = true; // ignore a slow response from a tab the user already left
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, tab, from, to]);

  const exportCurrent = () => {
    if (!data) return;
    if (tab === 'gstr1') {
      const g = data as Gstr1Data;
      const s = buildGstr1(g);
      exportSheets(`GSTR1_${g.business.gstin || 'business'}_${g.from}_${g.to}`, [
        { name: 'Summary', rows: s.summary }, { name: 'b2b', rows: s.b2b }, { name: 'b2cl', rows: s.b2cl },
        { name: 'b2cs', rows: s.b2cs }, { name: 'cdnr', rows: s.cdnr }, { name: 'cdnur', rows: s.cdnur },
        { name: 'hsn', rows: s.hsn }, { name: 'docs', rows: s.docs },
      ]);
      return;
    }
    if (tab === 'profit') {
      const p = data as ProfitReport;
      exportSheets(`profit-loss_${p.from}_${p.to}`, [
        { name: 'Summary', rows: [
          { Particulars: 'Net revenue (taxable)', Amount: n(p.totals.revenue) },
          { Particulars: 'Recorded purchases (taxable)', Amount: n(p.totals.purchases) },
          { Particulars: 'Operating expenses', Amount: n(p.totals.expenses) },
          { Particulars: 'Profit / (loss)', Amount: n(p.totals.profit) },
        ] },
        { name: 'Monthly', rows: p.monthly.map((r) => ({
          Month: r.month, Revenue: n(r.revenue), Purchases: n(r.purchases),
          Expenses: n(r.expenses), 'Profit / (loss)': n(r.profit),
        })) },
      ]);
      return;
    }
    if (tab === 'gst') {
      const g = data as GstSummary;
      const outTax = n(g.output.cgst) + n(g.output.sgst) + n(g.output.igst);
      const inTax = n(g.input.cgst) + n(g.input.sgst) + n(g.input.igst);
      exportSheets(`gst-summary_${g.from}_${g.to}`, [
        { name: 'Summary', rows: [
          { Head: 'Output (sales)', Taxable: n(g.output.taxable), CGST: n(g.output.cgst), SGST: n(g.output.sgst), IGST: n(g.output.igst), 'Total tax': outTax },
          { Head: 'Input (purchases)', Taxable: n(g.input.taxable), CGST: n(g.input.cgst), SGST: n(g.input.sgst), IGST: n(g.input.igst), 'Total tax': inTax },
          { Head: 'Net (output - input)', Taxable: '', CGST: n(g.output.cgst) - n(g.input.cgst), SGST: n(g.output.sgst) - n(g.input.sgst), IGST: n(g.output.igst) - n(g.input.igst), 'Total tax': outTax - inTax },
        ] },
        { name: 'Rate-wise', rows: g.outputByRate.map((r) => ({ 'GST %': n(r.rate), Taxable: n(r.taxable), Tax: n(r.tax) })) },
        { name: 'HSN summary', rows: g.hsnSummary.map((r) => ({ 'HSN/SAC': r.hsnSac, 'GST %': n(r.rate), Quantity: n(r.quantity), Taxable: n(r.taxable), CGST: n(r.cgst), SGST: n(r.sgst), IGST: n(r.igst) })) },
      ]);
    } else {
      exportSheets(`${tab}_${isoDate()}`, [{ name: TABS.find((t) => t.id === tab)!.label, rows: data as Row[] }]);
    }
  };

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Live figures from your invoices, purchases, stock and cash book."
        actions={
          <>
            {(tab === 'gst' || tab === 'gstr1' || tab === 'profit') && (
              <>
                <input type="date" className="min-h-10 rounded-md border border-slate-300 px-3 py-2 text-base sm:text-sm" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
                <input type="date" className="min-h-10 rounded-md border border-slate-300 px-3 py-2 text-base sm:text-sm" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
              </>
            )}
            <Button variant="secondary" onClick={exportCurrent} disabled={!data}>Export Excel</Button>
            <Button variant="secondary" onClick={() => window.print()} disabled={!data}>Print</Button>
          </>
        }
      />
      <div className="no-print mb-4 flex flex-wrap gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`-mb-px min-h-11 border-b-2 px-4 py-2 text-sm font-medium ${tab === t.id ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="print-area">
        {!data && !error ? <Spinner /> : data ? (
          tab === 'gst' ? <GstView g={data as GstSummary} />
            : tab === 'gstr1' ? <Gstr1View g={data as Gstr1Data} />
            : tab === 'receivables' ? <SimpleTable rows={data as Row[]} money={['invoiced', 'paid', 'outstanding']} dates={['oldestInvoice', 'earliestDue']}
                columns={[['customerName', 'Customer'], ['invoices', 'Invoices'], ['invoiced', 'Invoiced'], ['paid', 'Paid'], ['outstanding', 'Outstanding'], ['oldestInvoice', 'Oldest invoice'], ['earliestDue', 'Earliest due'], ['overdue', 'Overdue']]} totalKey="outstanding" />
            : tab === 'payables' ? <SimpleTable rows={data as Row[]} money={['billed', 'paid', 'outstanding']} dates={['oldestBill']}
                columns={[['supplierName', 'Supplier'], ['bills', 'Bills'], ['billed', 'Billed'], ['paid', 'Paid'], ['outstanding', 'Outstanding'], ['oldestBill', 'Oldest bill']]} totalKey="outstanding" />
            : tab === 'stock' ? <SimpleTable rows={data as Row[]} money={['purchasePrice', 'salePrice', 'costValue', 'saleValue']}
                columns={[['sku', 'SKU'], ['name', 'Product'], ['category', 'Category'], ['quantity', 'Qty'], ['unit', 'Unit'], ['purchasePrice', 'Cost price'], ['costValue', 'Cost value'], ['saleValue', 'Sale value']]} totalKey="costValue" />
            : tab === 'profit' ? <ProfitView p={data as ProfitReport} />
            : <SimpleTable rows={data as Row[]} money={['invoiceSales', 'counterSales', 'purchases', 'expenses']}
                columns={[['month', 'Month'], ['invoiceSales', 'Invoice sales (taxable)'], ['counterSales', 'Counter sales'], ['purchases', 'Purchases (taxable)'], ['expenses', 'Expenses']]} />
        ) : null}
      </div>
    </>
  );
}

function ProfitView({ p }: { p: ProfitReport }) {
  const t = p.totals;
  const money = (v: Num) => inr(n(v));
  const margin = n(t.revenue) > 0 ? n(t.profit) / n(t.revenue) * 100 : 0;
  return (
    <div className="space-y-6">
      <Card title={`Profit & Loss · ${displayDate(p.from)} to ${displayDate(p.to)}`}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-4"><p className="text-xs text-slate-500">Net revenue (taxable)</p><p className="mt-1 text-xl font-semibold">{money(t.revenue)}</p></div>
          <div className="rounded-lg bg-slate-50 p-4"><p className="text-xs text-slate-500">Recorded purchases</p><p className="mt-1 text-xl font-semibold">{money(t.purchases)}</p></div>
          <div className="rounded-lg bg-slate-50 p-4"><p className="text-xs text-slate-500">Operating expenses</p><p className="mt-1 text-xl font-semibold">{money(t.expenses)}</p></div>
          <div className="rounded-lg bg-indigo-50 p-4"><p className="text-xs text-indigo-700">Profit / (loss)</p><p className={`mt-1 text-xl font-semibold ${n(t.profit) < 0 ? 'text-rose-700' : 'text-indigo-900'}`}>{money(t.profit)}</p><p className="mt-1 text-xs text-slate-500">Margin: {margin.toFixed(2)}%</p></div>
        </div>
        <p className="mt-4 text-xs text-slate-500">Management estimate: issued invoice taxable value less issued credit notes, recorded purchase taxable value and recorded expenses. GST is excluded. Purchase bills are a cost proxy, not inventory-based COGS or a statutory financial statement.</p>
      </Card>
      <Card title="Monthly profit breakdown">
        <div className="-m-5 overflow-x-auto"><table className="w-full">
          <thead><tr><Th>Month</Th><Th right>Net revenue</Th><Th right>Purchases</Th><Th right>Expenses</Th><Th right>Profit / (loss)</Th></tr></thead>
          <tbody>{p.monthly.map((r) => <tr key={r.month}><Td>{r.month}</Td><Td right>{money(r.revenue)}</Td><Td right>{money(r.purchases)}</Td><Td right>{money(r.expenses)}</Td><Td right className="font-semibold">{money(r.profit)}</Td></tr>)}
            {p.monthly.length === 0 && <tr><Td>No activity in this period.</Td></tr>}</tbody>
        </table></div>
      </Card>
    </div>
  );
}

function Gstr1View({ g }: { g: Gstr1Data }) {
  const s = buildGstr1(g);
  const sections: [string, Row[]][] = [['B2B', s.b2b], ['B2CL', s.b2cl], ['B2CS', s.b2cs], ['CDNR', s.cdnr], ['CDNUR', s.cdnur], ['HSN', s.hsn]];
  const [open, setOpen] = useState('B2B');
  const rows = sections.find(([k]) => k === open)?.[1] ?? [];
  const cols = rows.length ? Object.keys(rows[0]) : [];
  return (
    <div className="space-y-6">
      <Card title={`GSTR-1 working for ${displayDate(g.from)} to ${displayDate(g.to)}${g.business.gstin ? ` · GSTIN ${g.business.gstin}` : ''}`}>
        <div className="-m-5 overflow-x-auto">
          <table className="w-full">
            <thead><tr><Th>Section</Th><Th right>Records</Th><Th right>Taxable value</Th></tr></thead>
            <tbody>
              {s.summary.map((r) => (
                <tr key={String(r.Section)}><Td>{String(r.Section)}</Td><Td right>{String(r.Records)}</Td><Td right>{inr(Number(r['Taxable Value']))}</Td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-6 text-xs text-slate-500">
          Use <b>Export Excel</b> to download all sheets (b2b, b2cl, b2cs, cdnr, cdnur, hsn, docs) in the GST offline-utility column format.
          Cancelled invoices are excluded. B2CL uses a limit of {inr(B2CL_LIMIT)} for inter-state unregistered invoices.
          E-commerce, exports/SEZ, reverse charge, cess and amendments are not included. Please have your CA verify before filing.
        </p>
      </Card>
      <Card title="Section details" actions={
        <div className="flex flex-wrap gap-1">
          {sections.map(([k, r]) => (
            <button key={k} onClick={() => setOpen(k)}
              className={`rounded px-2 py-1 text-xs font-medium ${open === k ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
              {k} ({r.length})
            </button>
          ))}
        </div>
      }>
        <div className="-m-5 max-h-[28rem] overflow-auto">
          {rows.length === 0 ? <p className="p-5 text-sm text-slate-400">No records in this section.</p> : (
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white"><tr>{cols.map((c) => <Th key={c}>{c}</Th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50">{cols.map((c) => <Td key={c}>{String(r[c] ?? '')}</Td>)}</tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}

function GstView({ g }: { g: GstSummary }) {
  const outTax = n(g.output.cgst) + n(g.output.sgst) + n(g.output.igst);
  const inTax = n(g.input.cgst) + n(g.input.sgst) + n(g.input.igst);
  const rows: [string, number, number, number, number, number][] = [
    ['Output tax (sales)', n(g.output.taxable), n(g.output.cgst), n(g.output.sgst), n(g.output.igst), outTax],
    ['Input tax (purchases)', n(g.input.taxable), n(g.input.cgst), n(g.input.sgst), n(g.input.igst), inTax],
  ];
  return (
    <div className="space-y-6">
      <Card title={`GST summary ${displayDate(g.from)} to ${displayDate(g.to)}`}>
        <div className="-m-5 overflow-x-auto">
          <table className="w-full">
            <thead><tr><Th /><Th right>Taxable</Th><Th right>CGST</Th><Th right>SGST</Th><Th right>IGST</Th><Th right>Total tax</Th></tr></thead>
            <tbody>
              {rows.map(([label, ...v]) => (
                <tr key={label}><Td className="font-medium">{label}</Td>{v.map((x, i) => <Td key={i} right>{inr(x)}</Td>)}</tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <Td>Net tax (before set-off rules)</Td><Td />
                <Td right>{inr(n(g.output.cgst) - n(g.input.cgst))}</Td>
                <Td right>{inr(n(g.output.sgst) - n(g.input.sgst))}</Td>
                <Td right>{inr(n(g.output.igst) - n(g.input.igst))}</Td>
                <Td right>{inr(outTax - inTax)}</Td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-6 text-xs text-slate-500">
          {n(g.output.invoices)} invoices, {n(g.output.creditNotes)} credit notes, {n(g.input.purchases)} purchase bills.
          Management summary only: ITC eligibility, cross-utilisation order and reverse charge are not applied. Verify with your CA before filing.
        </p>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Sales by GST rate">
          <div className="-m-5"><table className="w-full">
            <thead><tr><Th>Rate</Th><Th right>Taxable</Th><Th right>Tax</Th></tr></thead>
            <tbody>
              {g.outputByRate.map((r) => <tr key={String(r.rate)}><Td>{n(r.rate)}%</Td><Td right>{inr(n(r.taxable))}</Td><Td right>{inr(n(r.tax))}</Td></tr>)}
              {g.outputByRate.length === 0 && <tr><Td className="text-slate-400">No sales in this period.</Td></tr>}
            </tbody>
          </table></div>
        </Card>
        <Card title="HSN/SAC summary (sales)">
          <div className="-m-5 max-h-96 overflow-auto"><table className="w-full">
            <thead><tr><Th>HSN/SAC</Th><Th right>Rate</Th><Th right>Qty</Th><Th right>Taxable</Th><Th right>Tax</Th></tr></thead>
            <tbody>
              {g.hsnSummary.map((r, i) => (
                <tr key={i}><Td>{r.hsnSac}</Td><Td right>{n(r.rate)}%</Td><Td right>{num(n(r.quantity), 3)}</Td><Td right>{inr(n(r.taxable))}</Td><Td right>{inr(n(r.cgst) + n(r.sgst) + n(r.igst))}</Td></tr>
              ))}
              {g.hsnSummary.length === 0 && <tr><Td className="text-slate-400">No sales in this period.</Td></tr>}
            </tbody>
          </table></div>
        </Card>
      </div>
    </div>
  );
}

function SimpleTable({ rows: input, columns, money = [], dates = [], totalKey }: {
  rows: Row[]; columns: [string, string][]; money?: string[]; dates?: string[]; totalKey?: string;
}) {
  const rows = Array.isArray(input) ? input : []; // defensive: never crash on an unexpected payload
  const total = totalKey ? rows.reduce((a, r) => a + Number(r[totalKey] ?? 0), 0) : 0;
  return (
    <Card title={`${rows.length} rows${totalKey ? ` · Total ${columns.find((c) => c[0] === totalKey)?.[1].toLowerCase()}: ${inr(total)}` : ''}`}>
      <div className="-m-5 overflow-x-auto">
        <table className="w-full">
          <thead><tr>{columns.map(([k, label]) => <Th key={k} right={money.includes(k) || k === 'quantity'}>{label}</Th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="hover:bg-slate-50">
                {columns.map(([k]) => {
                  const v = r[k];
                  return (
                    <Td key={k} right={money.includes(k) || k === 'quantity'}>
                      {money.includes(k) ? inr(Number(v ?? 0)) : dates.includes(k) ? displayDate(v ? String(v) : undefined)
                        : k === 'quantity' ? num(Number(v ?? 0), 3) : String(v ?? '')}
                    </Td>
                  );
                })}
              </tr>
            ))}
            {rows.length === 0 && <tr><Td className="text-slate-400">Nothing to show.</Td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
