# Customer ledger / statement of account (module, V10)

Status: **code written, NOT compiled, built or tested.** Approved decisions: all members (incl. staff) can see statements;
no opening-balance field (read-only module).

## What it does
- Customers page: new **Balance** column (outstanding = total - paid - credited, same rule as receivables) and a **Statement** link; the customer name also opens the statement.
- Statement page `/app/customers/:id/ledger`:
  - Period (default: 1 April of the current financial year to today). Entries before the period form the **opening balance**.
  - Cards: Opening, Billed, Received & credited, Closing (plus "Outstanding today").
  - Table: Date, Type (Invoice / Credit note / Payment), Reference (links to the document), Details (due date, credit-note reason, payment mode + reference), Debit, Credit, running Balance; opening and closing rows.
  - Export Excel, Print / Save PDF (header with your business name, address, GSTIN and the customer details), Share balance by WhatsApp / email.
- Cancelled invoices are excluded. Walk-in invoices without a selected customer cannot appear (they have no customer link).
- Same-day order: invoice, then credit note, then payment.

## API
- `GET /api/businesses/{b}/customers/{id}/ledger?from=YYYY-MM-DD&to=YYYY-MM-DD` (any member; 404 for other businesses; max 5 years)
- `GET /api/businesses/{b}/customers/balances`

## Files
Created: `backend/src/main/resources/db/migration/V10__customer_ledger_indexes.sql`, `backend/.../customer/LedgerCalculator.java`,
`backend/.../customer/CustomerLedgerController.java`, test `backend/src/test/.../customer/LedgerCalculatorTest.java`,
`frontend/src/pages/app/CustomerLedger.tsx`, `frontend/src/lib/share.ts`, `docs/CUSTOMER_LEDGER.md`.
Modified: `frontend/src/pages/app/Customers.tsx` (balance column, statement link), `frontend/src/pages/app/Reminders.tsx`
(uses lib/share.ts, no behaviour change), `frontend/src/lib/types.ts`, `frontend/src/App.tsx` (route), `scripts/smoke_test.py` (+9 checks).

## Database (V10)
Two indexes only: `ix_invoices_customer (business_id, customer_id, invoice_date)`, `ix_invoice_payments_invoice (invoice_id, paid_on)`.
No columns, tables or data changes. Rollback: nothing needed (older code ignores indexes).

## Deploy + test
```bash
cd ~/digitaloffice-0.6
git checkout main && git checkout -b customer-ledger
# copy the files above, then:
./scripts/upgrade.sh
docker compose logs backend | grep -E "Migrating|Successfully applied"      # expect version "10 - customer ledger indexes"
python3 scripts/smoke_test.py --base-url http://127.0.0.1:8181 --report docs/TEST_REPORT_ledger.md   # expect 167 passed
```

## Browser checklist
1. Customers: Balance column shows amounts for customers with unpaid invoices, "-" otherwise; "Statement" link per row.
2. Open a statement: 4 cards, table with opening row, invoices / credit notes / payments, closing row; running balance ends at the closing balance.
3. Change the From date to after the last transaction: everything moves into the opening balance.
4. Export Excel opens with opening and closing rows; Print shows the business header and customer block.
5. Phone width: cards stack, table scrolls sideways.
6. Staff user: can open statements (by design).
