# Database Audit - DigitalOffice 0.5.0

> **P0 VERIFIED ON DEV - 11 Dec 2026:** V1-V8 applied cleanly to a fresh PostgreSQL 16.16 database ("Successfully applied 8 migrations ... now at version v8"); credit columns behave as expected (smoke test 128/128). The V8 **backfill of 0.5 credit notes was never exercised**: the user removed the old 0.5 database, so it is not applicable. Backups: nightly cron recommended (this DB is now the only copy).
>
> **P0 update - 0.6.0-p0 (11 Dec 2026).** Migration **V8** added (`V8__p0_credit_notes_permissions_stock.sql`), additive only, NOT yet applied to any database.
>
> | V8 change | Purpose |
> |---|---|
> | `do_invoices`: `credited_total` NUMERIC(14,2) default 0, `credit_status` VARCHAR(10) default 'NONE' (CHECK NONE/PARTIAL/FULL), `client_request_id` VARCHAR(64), `credit_reason` VARCHAR(500) | Cumulative credit tracking, idempotency |
> | Unique partial index `uq_invoices_client_request (business_id, client_request_id)`; index on `original_invoice_id` | Duplicate-submit protection; credit-note lookup |
> | `do_invoice_items.original_item_id` (FK to `do_invoice_items`) + index | Per-line credited quantities |
> | Backfill: link existing credit-note lines by `line_no`; `credited_total` = sum of issued credit notes; status FULL/PARTIAL; invoices credited more than once (bug B1) get an `OVER_CREDITED_REVIEW` audit row | Existing data consistent with the new rules; no rows deleted |
> | `do_businesses.staff_can_view_financials` BOOLEAN default false | Staff permission toggle |
> | `do_stock_movements.override_reason` VARCHAR(500) | Owner negative-stock override |
> | Indexes `ix_products_barcode`, `ix_invoices_unpaid` | Scanner lookup, reminders |
>
> D1: compose no longer has a DB password default and binds 5432 to 127.0.0.1; prod refuses weak passwords (existing volume: change with `ALTER USER`). D8: fixed via application timezone (`BusinessDates`). Other findings unchanged. Rollback = restore the pre-upgrade backup; 0.5.0 code can also start against V8 (columns are defaulted) but would not maintain `credited_total`.

PostgreSQL 16, Flyway migrations V1 to V7 (all additive). Static review only.

## Migrations
| Version | Content | Destructive? |
|---|---|---|
| V1 | All spec tables (core, GST, inventory, finance, HR, documents, audit, counters) | No |
| V2 | Plans, features, plan-features, GST rates seed | No |
| V3 | Quotation/purchase tax columns, HR columns, indexes | No |
| V4 | `do_business_invites`, email indexes | No |
| V5 | `do_document_blobs` (bytea), `do_documents.mime_type` | No |
| V6 | `discount_percent` on item tables, `do_purchase_items.discount` | No |
| V7 | `do_businesses.logo_data_url`, `document_settings` | No |

**Rollback strategy:** Flyway Community has no undo migrations. Rollback = restore the backup taken just before the upgrade (`scripts/backup.sh` → `scripts/restore.sh`). Every migration so far only adds columns or tables, so older application versions keep working against a newer schema. This "forward-compatible" property should stay a rule.

## Findings

| # | Severity | Finding | Recommendation |
|---|---|---|---|
| D1 | **High** | Default credentials `digitaloffice/digitaloffice` in compose and `application.yml`; **port 5432 published on 0.0.0.0**. | Strong password in `.env`; remove the `ports:` mapping (or bind to 127.0.0.1) |
| D2 | High | Cloud file contents stored as **bytea in the main database** (quota 500 MB per user). The database and nightly dumps grow with user files; restores get slower. | Acceptable for pilot; move to S3-compatible storage (spec 12.2) before opening cloud storage widely |
| D3 | Medium | Data isolation is enforced **only in application code** (`business_id` checks). No row-level security. One missed check = cross-tenant leak. | Keep the `require()` pattern; add an automated test that calls every endpoint with a foreign business id |
| D4 | Medium | Missing foreign keys: `do_invoice_items.product_id`, `do_quotation_items.product_id`, `do_stock_movements.reference_id` (polymorphic), `do_audit_logs` (none). | Add FKs for product_id with `ON DELETE RESTRICT` (products are never deleted) |
| D5 | Medium | Unused spec tables: `do_stock_balances`, `do_warehouses`, `do_leave_records`, `do_templates`, `do_subscriptions`, `do_payments`, `do_subscription_events`, `do_tax_rates`, `do_sales.invoice_id`. | Fine as placeholders; the subscription tables will be used in P2 |
| D6 | Medium | Stock balance = `SUM(quantity)` over all movements, recomputed for every product list. | Index exists (`ix_stock_movements_product`); add a maintained balance table or materialised view when movements exceed ~500k |
| D7 | Medium | `do_expenses.category` is free text, not an FK to `do_expense_categories`. | Low priority; reporting groups by text |
| D8 | Low | `do_document_counters.fiscal_year` uses UTC dates (see BACKEND B3). | Fix the application timezone |
| D9 | Low | Monetary columns `NUMERIC(14,2)`, quantities `NUMERIC(14,3)`, percentages `NUMERIC(5,2)`. Correct for INR. | No action |
| D10 | Low | No retention policy for audit logs, document versions (kept: last 10) or deleted users. | Define it with account deletion (P2) |

## Indexes (adequate for current scale)
Invoices `(business_id, invoice_date)`, unique `(business_id, invoice_number)`; quotations and purchases by date; stock movements `(business_id, product_id, movement_date)`; products `(business_id, name)` and unique SKU; customers, suppliers and employees by name; attendance unique `(employee_id, date)`; salary unique `(employee_id, month)`; invites by lower(email); documents by owner.

Missing but useful later: `do_products (business_id, barcode)` for scanner lookup (currently a full scan per lookup), and `do_invoices (business_id, payment_status)` for reminders.

## Backup and restore
- `scripts/backup.sh`: `pg_dump -Fc`, verifies with `pg_restore --list`, 14-day retention.
- `scripts/restore.sh --test`: restores into a scratch database and prints row counts.
- **Not confirmed:** whether the nightly cron is installed on the server, and whether backups are copied off the server. Until both are true, data loss risk is **High**.
