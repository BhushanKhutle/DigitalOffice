# P1.1 - Reverse a wrongly recorded payment (V11)

Status: **code written, NOT compiled, built or tested.**

## Behaviour
- Invoice, purchase and salary pages show the list of payments (date, mode, reference, amount).
- OWNER / ADMIN see **Reverse** on each payment -> in-app dialog with mandatory reason (5-500 characters).
- The payment is **kept** and shown struck through with "Reversed: <reason> (<name>)". Nothing is deleted.
- The document's paid amount and status are recalculated (invoices take credit notes into account).
- Afterwards the balance is due again: reminders, receivables, customer ledger, supplier outstanding all follow.
  An invoice / purchase with no remaining payment can be cancelled again; an unpaid salary record can be recalculated.
- Staff get 403. Reversing the same payment twice -> 409. Payment of another document -> 404. Short reason -> 400.
- Each reversal is in the audit log (`PAYMENT_REVERSED`, amount, reason). Document row and payment row are locked during the reversal.

## Database - V11__payment_reversal.sql (additive)
`reversed_at`, `reversed_by`, `reversal_reason` on `do_invoice_payments`, `do_supplier_payments`, `do_salary_payments`;
`created_by` on supplier and salary payments (now filled when recording); index on `do_supplier_payments (purchase_id)`.
No data changes. Rollback: restore the pre-upgrade backup (old code ignores the new columns; totals stay correct).

## API
- `GET  .../invoices/{id}/payments` (new) · `POST .../invoices/{id}/payments/{paymentId}/reverse` `{reason}` -> invoice
- `GET  .../purchases/{id}/payments` (new) · `POST .../purchases/{id}/payments/{paymentId}/reverse` -> purchase
- `GET  .../salaries/{id}/payments` (now incl. reversal fields) · `POST .../salaries/{id}/payments/{paymentId}/reverse` -> salary record

## Files
Created: `backend/src/main/resources/db/migration/V11__payment_reversal.sql`, `backend/.../common/PaymentReversalService.java`,
test `backend/src/test/.../common/PaymentReversalServiceTest.java`, `frontend/src/components/PaymentsList.tsx`, this doc.
Modified: `invoice/InvoiceController.java`, `purchase/PurchaseController.java`, `purchase/PurchaseService.java` (created_by, reversal fields
in supplier payment history), `hr/HrController.java`, `hr/HrService.java` (created_by, payment list fields, salaryRecord getter),
`customer/CustomerLedgerController.java` (ignores reversed payments), `pages/app/InvoiceView.tsx`, `pages/app/PurchaseView.tsx`,
`pages/app/Salary.tsx`, `pages/app/Suppliers.tsx` (reversed shown struck through), `scripts/smoke_test.py` (+15 checks).

## Deploy + test
```bash
cd ~/digitaloffice-0.6
git checkout main && git checkout -b p1-1-payment-reversal
# copy the files, then:
./scripts/upgrade.sh
docker compose logs backend | grep -E "Migrating|Successfully applied"   # version "11 - payment reversal"
python3 scripts/smoke_test.py --base-url http://127.0.0.1:8181 --report docs/TEST_REPORT_p1_1.md   # expect 182 passed
```

## Browser checklist
1. Invoice with a payment: Status card lists the payment; owner sees Reverse; the reason button stays disabled under 5 characters.
2. After reversing: payment struck through with the reason; status Unpaid / Part paid; "Record payment" form is back; Cancel invoice is possible if nothing else is paid.
3. Purchase: same; Suppliers history shows the reversed payment struck through.
4. Salary: select an employee with a payment, reverse it, status back to Unpaid / Part paid.
5. Staff user: no Reverse button (and the API refuses).
