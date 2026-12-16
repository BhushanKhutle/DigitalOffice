#!/usr/bin/env python3
# DigitalOffice POS Phase 3 patch. Source edits only; backups are created.
from pathlib import Path
from datetime import datetime
import shutil, sys

ROOT = Path(__file__).resolve().parent
BACKUP = ROOT / "backups" / ("pre-pos-phase3-" + datetime.now().strftime("%Y%m%d-%H%M%S"))
CHANGED = []

def once(s, old, new, name):
    count = s.count(old)
    if count != 1:
        raise RuntimeError(f"{name}: expected one source anchor, got {count}. Nothing changed.")
    return s.replace(old, new, 1)

def write(rel, content):
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    if p.exists():
        b = BACKUP / rel
        b.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, b)
    p.write_text(content, encoding="utf-8")
    CHANGED.append(rel)

def main():
    if not (ROOT / "backend/pom.xml").exists() or not (ROOT / "frontend/package.json").exists():
        raise RuntimeError("Run from digitaloffice-0.8 project root.")

    # POS tender rules: exact cash due; split supports either UPI or Card; digital needs explicit cashier acknowledgement.
    rel = "frontend/src/pages/app/POS.tsx"
    p = ROOT / rel
    s = p.read_text(encoding="utf-8")
    s = once(s,
        "  const [splitDigital, setSplitDigital] = useState('');",
        "  const [splitDigital, setSplitDigital] = useState('');\n  const [splitDigitalMode, setSplitDigitalMode] = useState<'UPI' | 'CARD'>('UPI');\n  const [digitalConfirmed, setDigitalConfirmed] = useState(false);",
        "payment state")
    old = '''      const tenderList = paymentMode === 'SPLIT'
        ? [
            ...(Number(splitCash) > 0 ? [{ amount: Number(splitCash), mode: 'CASH', reference: '' }] : []),
            ...(Number(splitDigital) > 0 ? [{ amount: Number(splitDigital), mode: 'UPI', reference: '' }] : []),
          ]
        : [{ amount: paymentMode === 'CASH' ? Number(amountReceived || 0) : Number(amountReceived || 0),
             mode: paymentMode, reference: '' }];
      const tenderTotal = tenderList.reduce((sum, t) => sum + t.amount, 0);'''
    new = '''      const tenderList = paymentMode === 'SPLIT'
        ? [
            ...(Number(splitCash) > 0 ? [{ amount: Number(splitCash), mode: 'CASH', reference: '' }] : []),
            ...(Number(splitDigital) > 0 ? [{ amount: Number(splitDigital), mode: splitDigitalMode, reference: '' }] : []),
          ]
        : [{ amount: totals.grand, mode: paymentMode, reference: '' }];
      const needsDigitalConfirmation = paymentMode === 'UPI' || paymentMode === 'CARD' ||
        (paymentMode === 'SPLIT' && Number(splitDigital) > 0);
      if (needsDigitalConfirmation && !digitalConfirmed) {
        throw new Error('Confirm the UPI/Card payment was received before completing billing.');
      }
      const tenderTotal = tenderList.reduce((sum, t) => sum + t.amount, 0);'''
    s = once(s, old, new, "tender list")

    # POS manual cash input is intentionally removed, with exact due shown instead.
    old = '''<Field label="Cash received"><input className={inputCls} type="number" min="0" step="0.01" value={amountReceived} onChange={e => setAmountReceived(e.target.value)} /></Field>'''
    new = '''{paymentMode === 'CASH'
              ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm">Exact cash due <b className="ml-2 text-lg">{inr(totals.grand)}</b><div className="text-xs text-emerald-800">Cash due is applied automatically.</div></div>
              : <div className="rounded-lg border border-slate-200 p-3 text-sm">Amount due <b className="ml-2 text-lg">{inr(totals.grand)}</b></div>}'''
    s = once(s, old, new, "cash received input")

    old = '''{paymentMode === 'SPLIT' && <div className="grid grid-cols-2 gap-2">'''
    new = '''{(paymentMode === 'UPI' || paymentMode === 'CARD') && <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"><input type="checkbox" checked={digitalConfirmed} onChange={e => setDigitalConfirmed(e.target.checked)} /><span>I confirm the {paymentMode} payment was received. This is cashier confirmation, not gateway verification.</span></label>}
          {paymentMode === 'SPLIT' && <div className="mb-2 space-y-2">
            <label className="block text-xs font-medium text-slate-600">Digital portion method<select className={inputCls} value={splitDigitalMode} onChange={e => setSplitDigitalMode(e.target.value as 'UPI' | 'CARD')}><option value="UPI">UPI</option><option value="CARD">Card</option></select></label>
            <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"><input type="checkbox" checked={digitalConfirmed} onChange={e => setDigitalConfirmed(e.target.checked)} /><span>I confirm the digital portion was received.</span></label>
          </div>}
          {paymentMode === 'SPLIT' && <div className="grid grid-cols-2 gap-2">'''
    s = once(s, old, new, "split payment input")

    # Successful payment clears confirmation.
    s = once(s,
        "      setCart([]); setAmountReceived(''); setSplitCash(''); setSplitDigital('');",
        "      setCart([]); setAmountReceived(''); setSplitCash(''); setSplitDigital(''); setDigitalConfirmed(false);",
        "checkout reset")
    write(rel, s)

    # Dedicated report endpoint. Uses existing V13 checkout ledger + invoice/shift/payment tables.
    rel = "backend/src/main/java/work/digitaloffice/pos/PosReportsController.java"
    if not (ROOT / rel).exists():
        java = '''package work.digitaloffice.pos;

import java.sql.Date;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.security.BusinessDates;

@RestController
@RequestMapping("/api/businesses/{businessId}/pos/reports")
public class PosReportsController {
    private final JdbcTemplate jdbc;
    private final BusinessAccessService access;
    public PosReportsController(JdbcTemplate jdbc, BusinessAccessService access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Map<String,Object> summary(@PathVariable Long businessId,
            @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate to) {
        access.requireFinancials(businessId);
        LocalDate end = to != null ? to : BusinessDates.today();
        LocalDate start = from != null ? from : end.withDayOfMonth(1);
        if (start.isAfter(end) || start.plusYears(1).isBefore(end))
            throw ApiException.badRequest("Invalid POS report date range (maximum one year)");
        Date df = Date.valueOf(start), dt = Date.valueOf(end);
        String base = " FROM do_pos_checkouts c JOIN do_invoices i ON i.id=c.invoice_id AND i.business_id=c.business_id "
                + "JOIN do_pos_shifts s ON s.id=c.shift_id AND s.business_id=c.business_id "
                + "WHERE c.business_id=? AND i.status='ISSUED' AND i.invoice_date BETWEEN ? AND ?";
        List<Map<String,Object>> totals = jdbc.queryForList(
                "SELECT COUNT(DISTINCT i.id) AS transactions, COALESCE(SUM(i.grand_total),0) AS sales, "
                + "COALESCE(SUM(i.amount_paid),0) AS collected " + base, businessId, df, dt);
        List<Map<String,Object>> payments = jdbc.queryForList(
                "SELECT p.payment_mode AS mode, COALESCE(SUM(p.amount),0) AS amount, COUNT(*) AS entries "
                + base + " JOIN do_invoice_payments p ON p.invoice_id=i.id GROUP BY p.payment_mode ORDER BY p.payment_mode",
                businessId, df, dt);
        List<Map<String,Object>> counters = jdbc.queryForList(
                "SELECT t.id AS \"terminalId\", t.name AS counter, COUNT(DISTINCT i.id) AS transactions, "
                + "COALESCE(SUM(i.grand_total),0) AS sales " + base
                + " JOIN do_pos_terminals t ON t.id=s.terminal_id GROUP BY t.id,t.name ORDER BY t.name",
                businessId, df, dt);
        List<Map<String,Object>> cashiers = jdbc.queryForList(
                "SELECT u.id AS \"cashierId\", u.display_name AS cashier, COUNT(DISTINCT i.id) AS transactions, "
                + "COALESCE(SUM(i.grand_total),0) AS sales " + base
                + " JOIN do_users u ON u.id=c.created_by GROUP BY u.id,u.display_name ORDER BY sales DESC",
                businessId, df, dt);
        Map<String,Object> out = new LinkedHashMap<>();
        out.put("from", start.toString());
        out.put("to", end.toString());
        out.put("totals", totals.isEmpty() ? Map.of() : totals.get(0));
        out.put("payments", payments);
        out.put("counters", counters);
        out.put("cashiers", cashiers);
        return out;
    }
}
'''
        write(rel, java)

    # Dedicated POS reports UI.
    rel = "frontend/src/pages/app/POSReports.tsx"
    tsx = '''import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';
import { inr } from '../../lib/format';

type Row = Record<string, string | number | null>;
interface Report { totals: Row; payments: Row[]; counters: Row[]; cashiers: Row[] }
export default function POSReports() {
  const { business } = useBusiness();
  const biz = useBizPath();
  const today = new Date().toISOString().slice(0,10);
  const [from,setFrom] = useState(today.slice(0,8) + '01');
  const [to,setTo] = useState(today);
  const [data,setData] = useState<Report|null>(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try { setData(await api<Report>(biz(`/pos/reports?from=${from}&to=${to}`))); }
    catch(e) { setError(errorMessage(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (business) void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [business?.id]);
  const sections:[string,Row[],string,string][] = data ? [
    ['Payment collection',data.payments,'mode','amount'],
    ['Counter performance',data.counters,'counter','sales'],
    ['Cashier performance',data.cashiers,'cashier','sales']
  ] : [];
  return <div className="space-y-5">
    <div><Badge tone="indigo">POS analytics</Badge><h1 className="mt-2 text-2xl font-bold">POS Billing Reports</h1><p className="text-sm text-slate-500">POS-only transactions, collection methods, counters and cashiers.</p></div>
    <Card><div className="flex flex-wrap items-end gap-3">
      <label className="text-sm">From<input className="mt-1 block rounded-lg border px-3 py-2" type="date" value={from} onChange={e=>setFrom(e.target.value)} /></label>
      <label className="text-sm">To<input className="mt-1 block rounded-lg border px-3 py-2" type="date" value={to} onChange={e=>setTo(e.target.value)} /></label>
      <Button onClick={load} loading={loading}>Apply</Button>
    </div></Card>
    {error && <Alert>{error}</Alert>}
    {loading && !data ? <Spinner/> : data && <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><div className="text-xs text-slate-500">Transactions</div><div className="mt-1 text-2xl font-bold">{Number(data.totals.transactions||0)}</div></Card>
        <Card><div className="text-xs text-slate-500">POS sales</div><div className="mt-1 text-2xl font-bold">{inr(Number(data.totals.sales||0))}</div></Card>
        <Card><div className="text-xs text-slate-500">Collected</div><div className="mt-1 text-2xl font-bold">{inr(Number(data.totals.collected||0))}</div></Card>
      </div>
      {sections.map(([title,rows,label,value]) => <Card key={title} title={title}>
        {!rows.length ? <p className="text-sm text-slate-500">No POS records for this period.</p> :
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-2">{label}</th><th className="py-2 text-right">Transactions / entries</th><th className="py-2 text-right">Amount</th></tr></thead><tbody>
          {rows.map((r,i)=><tr key={i} className="border-b last:border-0"><td className="py-2">{String(r[label]??'')}</td><td className="py-2 text-right">{Number(r.transactions??r.entries??0)}</td><td className="py-2 text-right font-semibold">{inr(Number(r[value]??0))}</td></tr>)}
        </tbody></table></div>}
      </Card>)}
    </>}
  </div>;
}
'''
    write(rel, tsx)

    # Route and navigation.
    rel = "frontend/src/App.tsx"
    s = read(rel)
    s = once(s, "const POS = lazy(() => import('./pages/app/POS'));",
        "const POS = lazy(() => import('./pages/app/POS'));\nconst POSReports = lazy(() => import('./pages/app/POSReports'));",
        "App import")
    s = once(s, '<Route path="pos" element={<POS />} />',
        '<Route path="pos" element={<POS />} />\n              <Route path="pos-reports" element={<POSReports />} />',
        "App route")
    write(rel, s)

    rel = "frontend/src/components/AppLayout.tsx"
    s = read(rel)
    s = once(s, "{ to: '/app/pos', label: 'POS Terminal', icon: 'cart' },",
        "{ to: '/app/pos', label: 'POS Terminal', icon: 'cart' },\n      { to: '/app/pos-reports', label: 'POS Reports', icon: 'chart', financial: true },",
        "navigation")
    write(rel, s)

    print("PHASE 3 PATCH INSTALLED")
    print("Backup:", BACKUP)
    for item in CHANGED:
        print("CHANGED:", item)
    print("No migration, tests, build, deploy, restart, commit or push performed.")
    print("Validate: (cd backend && mvn test) && (cd frontend && npm run build)")

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("PATCH ABORTED:", exc, file=sys.stderr)
        sys.exit(1)

