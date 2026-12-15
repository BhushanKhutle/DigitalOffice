# Backend Audit - DigitalOffice 0.5.0

> **P0 VERIFIED ON DEV - 11 Dec 2026:** build (unit tests ran inside it) OK, V1-V8 OK, smoke test 128/128 PASS (credit notes, negative stock + override, staff 403s, all 0.5 features), browser checks OK. Read "Code done, not tested" below as **verified on dev**. Production-refusal startup check: deferred, not tested.
>
> **P0 update - 0.6.0-p0 (11 Dec 2026).** "Code done, not tested" = written, NOT compiled or run yet.
>
> | # | P0 status | What changed |
> |---|---|---|
> | B1 | Code done, not tested | Duplicate submissions blocked: `clientRequestId` (unique index) + row lock on the original invoice; repeat request returns the same note. Partial credit notes per line/quantity; over-credit rejected (400); no credit after FULL (409). |
> | B2 | Code done, not tested | `credited_total` / `credit_status` (NONE/PARTIAL/FULL) on the invoice. Outstanding = total - paid - credited everywhere (receivables, reminders, dashboard, payments). FULL only when every line quantity is credited. Optional restock of returned goods. |
> | B3 | Code done, not tested | `BusinessDates.today()` (Asia/Kolkata) replaces `LocalDate.now()` in invoices, quotations, purchases, HR, reports, imports; SQL `CURRENT_DATE` replaced by a parameter; JVM default TZ set. Unit test `BusinessDatesTest`. |
> | B4 | Open (P1.3) | |
> | B5 | Code done, not tested | Every negative movement (manual OUT/adjustment, purchase cancel) blocked below zero (409); OWNER may override with a mandatory reason, stored on the movement and in the audit log. |
> | A2 | Code done, not tested | Backend Docker build runs unit tests (no `-DskipTests`). New: `CreditNoteCalculatorTest`, `ProductionSafetyCheckTest`, `BusinessDatesTest`. |
> | A3 | Code done, not tested | Catch-all exception handler; no internal messages to clients. |
> | A7 | Partly | Request id in logs and error bodies. No structured/JSON logging yet. |
> | A9 | Code done, not tested | Demo seeder only when `APP_ENV=dev` and dev login enabled. |
> | A10 | Code done, not tested | Reports/profit/purchases/supplier balances/cost prices need OWNER/ADMIN (or owner-enabled staff). Payment reminders stay available to staff. |

Static review of `backend/`. Nothing was compiled or executed for this report.

## Summary
The Spring Boot service is reasonably layered and consistently enforces business isolation through `BusinessAccessService`. GST arithmetic is centralised and unit-tested. Stock is a proper transaction ledger. The main problems are a few **business-logic bugs** in credit notes and dates, **entities returned directly as API responses**, very little automated testing (the one unit test is skipped in the Docker build), and no structured logging.

## Business-logic bugs (critical for a billing product)

| # | Severity | Finding | Impact | Evidence |
|---|---|---|---|---|
| B1 | **Critical** | **A credit note can be issued any number of times for the same invoice.** `createCreditNote` checks only type and not-cancelled, not whether a credit note already exists. | Output GST understated in reports and GSTR-1; credited amount double-counted | `InvoiceService.createCreditNote` |
| B2 | **High** | After a credit note, the original invoice still shows as **unpaid/outstanding**: receivables, dashboard and payment reminders keep chasing a credited invoice. A credit note also never restores stock (documented as intentional) and there is no partial credit note. | Wrong receivables; reminders sent for invoices already credited | `ReportController.receivables/unpaidInvoices`, `Dashboard.tsx` |
| B3 | **High** | **Timezone:** the backend container runs in UTC. `LocalDate.now()` and SQL `CURRENT_DATE` are UTC. Between **00:00 and 05:30 IST**: marking today's attendance is rejected as a "future date"; the default invoice date is yesterday; "days overdue" is off by one; financial-year rollover on 1 April happens 5.5 h late. | Daily-use failures for Indian users | `HrService.saveAttendance`, `InvoiceService.create`, `ReportController` |
| B4 | **High** | "Profit" in Sales & Expenses and the dashboard "Sales this month" use **only manual sales entries**, not GST invoices or purchases. Profit is misleading once invoicing is used. | Wrong business reports | `FinanceController.summary` |
| B5 | Medium | Stock can still go negative through **manual Stock OUT/adjustment**, **purchase cancel** (reversal), or demo data created before the stock rule. Only invoice creation is blocked. | Inconsistent with the "no invoice without stock" rule | `StockService.record`, `PurchaseService.cancel` |
| B6 | Medium | A payment recorded by mistake cannot be reversed or edited (invoice, supplier or salary payments). | Needs DB edits to correct | `InvoiceService.recordPayment`, `PurchaseService`, `HrService` |
| B7 | Medium | Invoice number becomes 17 characters after 9,999 invoices in a year with a 5-character prefix (GST limit 16). | Edge case for large shops | `DocumentNumberService.next` |
| B8 | Low | `do_tax_rates` table is unused; GST rates are hard-coded in the frontend (`GST_RATES`); the backend accepts any 0-100 rate. | Rate list maintained in two places | `lib/states.ts` |

## Architecture and code-quality findings

| # | Severity | Finding | Evidence |
|---|---|---|---|
| A1 | High | **Entities are returned directly** as JSON (Business, Invoice, Product, Employee…). Every `GET /businesses` includes the **logo data URL (up to ~400 KB)** for every business. Schema changes leak into the API. | `BusinessController.mine`, `InvoiceController.get` |
| A2 | High | **Tests:** one unit-test class (`GstCalculatorTest`). The Docker build uses `-DskipTests`, so it never runs. No integration tests in the build; `scripts/smoke_test.py` is external and manual. | `backend/Dockerfile`, `src/test` |
| A3 | Medium | No catch-all exception handler, and `server.error.include-message: always`. Unexpected exceptions (JDBC, NPE) return their raw message to the client, which may include SQL or table names. | `GlobalExceptionHandler`, `application.yml` |
| A4 | Medium | Duplicate tax-document logic: `InvoiceService` keeps its own party/line code while quotations and purchases use `TaxDocumentSupport`. | `InvoiceService.create` |
| A5 | Medium | Controllers hold transactions and business logic in several modules (inventory import, customers, finance, HR controller), mixing JPA and `JdbcTemplate`. It works, but logic isn't reusable or unit-testable. | `InventoryController`, `CustomerController`, `FinanceController` |
| A6 | Medium | No pagination on list endpoints (`/invoices`, `/products`, `/customers`, `/purchases`, `/quotations`). Stock balances are computed by summing **all** movements on every product list call (`do_stock_balances` exists but is unused). | `StockService.balances` |
| A7 | Medium | No structured logging, request IDs or access log; nothing explicit for log level or rotation. | `application.yml` |
| A8 | Low | Audit log is written for financial operations but there is no API or UI to read it. | `AuditService` |
| A9 | Low | `DemoDataSeeder` runs whenever dev login is on; demo data could be created in a production database by mistake. | `demo/DemoDataSeeder` |
| A10 | Low | Reports are visible to STAFF, including cost prices (stock valuation) and payables. This may be intended; confirm. | `ReportController` uses `require`, not `requireManager` |

## What is solid
- Every business-scoped endpoint calls `access.require(businessId)`; non-members get 404, so business IDs can't be probed.
- All SQL is parameterised (JdbcTemplate `?` placeholders); no string-built SQL with user input.
- Bean Validation on request records; GSTIN, state code, HSN and discount ranges validated.
- Gap-free document numbers using an `INSERT … ON CONFLICT … RETURNING` counter inside the transaction.
- Stock is a ledger with an audit trail; invoice stock check uses row locks (`FOR UPDATE`) in a consistent order.
- Invoices and purchases are never hard-deleted (cancel plus reversal).
- Server-side enforcement of roles (OWNER/ADMIN/STAFF) for cancel, delete, salary and team actions.

## Module classification

| Module | Status |
|---|---|
| Auth (Google verify, JWT, dev login) | Implemented; Google **needs testing**; dev login **must be off in prod** |
| Business, team, roles, invites | Implemented, needs testing (0.3.0 not run) |
| Customers, suppliers (+ import) | Implemented, needs testing |
| Products, categories, stock ledger, barcode lookup, import | Implemented, needs testing (0.5.0) |
| GST invoices, payments, cancel | Implemented; **credit notes need fixing (B1, B2)** |
| Quotations (+ convert) | Implemented, needs testing |
| Purchases, supplier payments | Implemented, needs testing |
| Sales and expenses | Implemented; **profit needs improvement (B4)** |
| Attendance, salary | Implemented; **timezone bug (B3)**; statutory payroll not implemented |
| Reports, GSTR-1 data | Implemented; GSTR-1 needs CA validation |
| Cloud documents | Implemented (Postgres bytea); S3 not implemented |
| Plans | Partially implemented (catalogue only) |
| Subscriptions, payments, webhooks, entitlements | **Not implemented** |
| Account deletion, data export | **Not implemented** |
