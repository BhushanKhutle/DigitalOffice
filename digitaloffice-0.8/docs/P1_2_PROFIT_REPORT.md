# P1.2 - Real Profit & Loss report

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
