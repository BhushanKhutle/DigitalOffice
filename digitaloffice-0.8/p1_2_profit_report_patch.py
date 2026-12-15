#!/usr/bin/env python3
from pathlib import Path
ROOT=Path.cwd()
def get(p):
    f=ROOT/p
    if not f.is_file(): raise SystemExit(f"Missing {p}")
    return f.read_text()
def put(p,s):
    (ROOT/p).write_text(s)
    print("UPDATED",p)

# Backend endpoint
p="backend/src/main/java/work/digitaloffice/report/ReportController.java"
s=get(p)
if '@GetMapping("/profit")' not in s:
    s=s.replace("import java.sql.Date;\n","import java.math.BigDecimal;\nimport java.sql.Date;\n",1)
    anchor='    @GetMapping("/monthly")\n'
    endpoint="""    /**
     * Management P&L: issued invoices less credit notes, recorded purchases and expenses.
     * Purchase bills are a cost proxy, not inventory-based cost of goods sold.
     */
    @GetMapping("/profit")
    @Transactional(readOnly = true)
    public Map<String, Object> profit(@PathVariable Long businessId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.requireFinancials(businessId);
        LocalDate[] r = range(from, to);
        Date df = Date.valueOf(r[0]), dt = Date.valueOf(r[1]);
        List<Map<String, Object>> monthly = jdbc.queryForList(\"\"\"
                WITH months AS (
                  SELECT to_char(d, 'YYYY-MM') AS month
                  FROM generate_series(date_trunc('month', ?::date), date_trunc('month', ?::date), interval '1 month') d
                ),
                revenue AS (
                  SELECT to_char(invoice_date, 'YYYY-MM') AS month,
                         SUM(CASE WHEN invoice_type = 'CREDIT_NOTE' THEN -taxable_total ELSE taxable_total END) AS amount
                  FROM do_invoices
                  WHERE business_id = ? AND status = 'ISSUED' AND invoice_date BETWEEN ? AND ?
                  GROUP BY 1
                ),
                purchases AS (
                  SELECT to_char(purchase_date, 'YYYY-MM') AS month, SUM(taxable_total) AS amount
                  FROM do_purchases
                  WHERE business_id = ? AND status = 'RECORDED' AND purchase_date BETWEEN ? AND ?
                  GROUP BY 1
                ),
                expenses AS (
                  SELECT to_char(expense_date, 'YYYY-MM') AS month, SUM(amount) AS amount
                  FROM do_expenses
                  WHERE business_id = ? AND expense_date BETWEEN ? AND ?
                  GROUP BY 1
                )
                SELECT m.month, COALESCE(rv.amount, 0) AS revenue,
                       COALESCE(p.amount, 0) AS purchases, COALESCE(e.amount, 0) AS expenses,
                       COALESCE(rv.amount, 0) - COALESCE(p.amount, 0) - COALESCE(e.amount, 0) AS profit
                FROM months m
                LEFT JOIN revenue rv ON rv.month = m.month
                LEFT JOIN purchases p ON p.month = m.month
                LEFT JOIN expenses e ON e.month = m.month
                ORDER BY m.month
                \"\"\", df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt);
        BigDecimal revenue = BigDecimal.ZERO, purchaseTotal = BigDecimal.ZERO, expenseTotal = BigDecimal.ZERO;
        for (Map<String, Object> row : monthly) {
            revenue = revenue.add(asDecimal(row.get("revenue")));
            purchaseTotal = purchaseTotal.add(asDecimal(row.get("purchases")));
            expenseTotal = expenseTotal.add(asDecimal(row.get("expenses")));
        }
        Map<String, Object> totals = new LinkedHashMap<>();
        totals.put("revenue", revenue);
        totals.put("purchases", purchaseTotal);
        totals.put("expenses", expenseTotal);
        totals.put("profit", revenue.subtract(purchaseTotal).subtract(expenseTotal));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from", r[0].toString()); out.put("to", r[1].toString());
        out.put("totals", totals); out.put("monthly", monthly);
        return out;
    }

    private static BigDecimal asDecimal(Object value) {
        if (value == null) return BigDecimal.ZERO;
        if (value instanceof BigDecimal decimal) return decimal;
        return new BigDecimal(value.toString());
    }

"""
    if anchor not in s: raise SystemExit("Missing /monthly endpoint anchor")
    put(p,s.replace(anchor,endpoint+anchor,1))
else: print("SKIP backend endpoint exists")

# Frontend
p="frontend/src/pages/app/Reports.tsx"
s=get(p)
if "interface ProfitReport" not in s:
    s=s.replace("type Tab = 'gst' | 'gstr1' | 'receivables' | 'payables' | 'stock' | 'monthly';",
                "type Tab = 'gst' | 'gstr1' | 'receivables' | 'payables' | 'stock' | 'monthly' | 'profit';",1)
    s=s.replace("  { id: 'monthly', label: 'Monthly trend' },\n",
                "  { id: 'monthly', label: 'Monthly trend' },\n  { id: 'profit', label: 'Profit & Loss' },\n",1)
    s=s.replace("interface GstSummary {\n","""interface ProfitReport {
  from: string; to: string;
  totals: { revenue: Num; purchases: Num; expenses: Num; profit: Num };
  monthly: { month: string; revenue: Num; purchases: Num; expenses: Num; profit: Num }[];
}
interface GstSummary {
""",1)
    s=s.replace("(tab === 'gst' || tab === 'gstr1') &&",
                "(tab === 'gst' || tab === 'gstr1' || tab === 'profit') &&",1)
    old="      monthly: '/reports/monthly',\n"
    if old not in s: raise SystemExit("Missing monthly API path")
    s=s.replace(old,old+"      profit: `/reports/profit?from=${from}&to=${to}`,\n",1)
    anchor="    if (tab === 'gst') {\n"
    exp="""    if (tab === 'profit') {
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
"""
    if anchor not in s: raise SystemExit("Missing GST export branch")
    s=s.replace(anchor,exp+anchor,1)
    anchor="            : <SimpleTable rows={data as Row[]} money={['invoiceSales', 'counterSales', 'purchases', 'expenses']}\n"
    if anchor not in s: raise SystemExit("Missing monthly render branch")
    s=s.replace(anchor,"            : tab === 'profit' ? <ProfitView p={data as ProfitReport} />\n"+anchor,1)
    component="""function ProfitView({ p }: { p: ProfitReport }) {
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

"""
    anchor="function Gstr1View({ g }: { g: Gstr1Data }) {\n"
    if anchor not in s: raise SystemExit("Missing Gstr1View insertion point")
    s=s.replace(anchor,component+anchor,1)
    put(p,s)
else: print("SKIP frontend component exists")

# Handoff and scope note
p="docs/HANDOFF.md"; s=get(p)
s=s.replace("P1.1 - Reverse a wrongly recorded payment (V11)**: approved, **code written, NOT yet built / deployed / tested.**",
            "P1.1 - Reverse a wrongly recorded payment (V11)**: deployed (user-confirmed; verification evidence not reviewed here).")
s=s.replace("| P1.1 | Reverse wrong payments (invoice / supplier / salary) - V11 | code written, untested |",
            "| P1.1 | Reverse wrong payments (invoice / supplier / salary) - V11 | deployed (user-confirmed; verification evidence pending) |")
s=s.replace("| P1.2 | Real profit report (invoices - credit notes - purchases - expenses) | **next: inspect + plan, then approval** |",
            "| P1.2 | Real profit report (invoices - credit notes - purchases - expenses) | patch applied; awaiting build/test/deploy verification |")
if "P1.2 patch applied" not in s:
    s=s.replace("## Current step (resume here)\n","## Current step (resume here)\n**P1.2 patch applied**; review diff, build, test and verify before deployment.\n\n",1)
put(p,s)

p="docs/P1_2_PROFIT_REPORT.md"
if not (ROOT/p).exists():
    (ROOT/p).write_text("""# P1.2 - Real Profit & Loss report

## Calculation
- Net revenue = issued invoice taxable totals less issued credit-note taxable totals.
- Purchases = taxable totals of RECORDED purchase bills.
- Expenses = recorded `do_expenses.amount`.
- Profit / (loss) = net revenue - purchases - expenses.
- GST is excluded; payment/reversal activity does not change this accrual-style report.

## Limitations
Purchase bills are a purchase-cost proxy, not inventory-based COGS. Counter sales (`do_sales`), payroll, stock adjustments, depreciation, income tax and other accruals are excluded. This is a management estimate, not a statutory or audited P&L.

## Security
Existing `access.requireFinancials(businessId)` authorization and parameterised read-only SQL. No schema migration. Existing report date validation applies (maximum one year).

## Verification required
1. Run `./scripts/upgrade.sh`.
2. Run `python3 scripts/smoke_test.py --base-url http://127.0.0.1:8181`.
3. Reconcile a period containing invoice, credit note, purchase and expense.
4. Verify empty periods, date filtering and unauthorized access.
5. Verify browser rendering, Excel export and print.
Do not mark deployed until test results are reviewed.
""",encoding="utf-8")
    print("CREATED",p)
else: print("SKIP existing",p)
print("Patch complete. Review git diff. No tests, migration or deployment were run.")

