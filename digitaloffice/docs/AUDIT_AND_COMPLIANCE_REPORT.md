# DigitalOffice.work - Audit, Compliance and Change Report

Release: **0.2.0** (10 Dec 2026). Baseline: 0.1.0 scaffold of 9 Dec 2026.
Requirement source: *Product Solution & Technical Architecture Document v2.0, 3 Jan 2026* (the attached PDF).

> **How this report was produced.** The code was reviewed and written in an environment that **cannot compile or run code**. Every "Implemented" status below means the code exists and was reviewed by reading. It does **not** mean it was executed. The testing section explains how to get real results: `scripts/smoke_test.py` runs 50+ automated end-to-end checks against your running server and writes a Markdown report.

---

## 1. Project audit (state before this release)

### 1.1 Architecture (kept as-is)
React 18 + TypeScript + Vite SPA (Tailwind 4), with Java 21 / Spring Boot 3.4 REST API, PostgreSQL 16 with Flyway migrations, and NGINX + Docker Compose. Stateless JWT auth (Google ID token verified server-side, plus dev/demo login). Every business endpoint is scoped `/api/businesses/{id}/...` and guarded by `BusinessAccessService.require()`, which returns 404 for non-members.

This matches section 6/7 of the spec, so the architecture was **preserved**. All changes below are additive.

### 1.2 Module status before this release

| Module | Status before | Notes |
|---|---|---|
| Auth (Google + dev/demo) | Functional | Google path needs a real client ID to verify |
| Business profile | Functional | |
| Customers | Functional | No pagination |
| GST invoices, credit notes, payments | Functional | |
| Products & stock ledger | Functional | **Product categories missing** (spec 4.3); no pagination with 125+ items |
| Sales & expenses | Functional | |
| **Quotations (4.2)** | **Missing**: tables only | |
| **Purchases & suppliers (4.5)** | **Missing**: tables only | |
| **Attendance (4.6)** | **Missing**: tables only | |
| **Salary (4.7)** | **Missing**: tables only | |
| **Reports** ("basic reports", phase 3) | **Missing** | Only the finance summary existed |
| Sheet / Writer / PDF | Functional (local-first) | Known fidelity gaps, see section 6 |
| Subscriptions & payments | UI only (disabled) | Phase 4 |
| Cloud documents | Missing | Phase 4 |

### 1.3 Issues found in the existing code

| # | Severity | Issue | Action |
|---|---|---|---|
| 1 | High | Quotation, purchase, attendance and salary modules required by spec section 4 did not exist | **Implemented** (section 3) |
| 2 | Medium | No product categories (spec 4.3) | **Implemented** (API + UI + filter) |
| 3 | Medium | Lists loaded everything with no pagination, which becomes unusable with the 125-product sample | **Pagination added** to products, quotations, purchases and suppliers (client-side) |
| 4 | Medium | GST/tax-document logic would be duplicated across new modules | **Extracted `TaxDocumentSupport`** (shared party/place-of-supply/line calculation), used by quotations and purchases |
| 5 | Low | No exports from business lists (spec 4.4/4.6 ask for exports) | **Excel export added** to products, quotations, purchases, suppliers, employees, attendance, salary and all reports |
| 6 | Low | `PurchaseController.list` read supplier names before the access check | **Fixed** (access check first) |
| 7 | Low | CSV export BOM written as an invisible literal (fragile) | New exports use an explicit `String.fromCharCode(0xfeff)` constant |
| 8 | Info | `InvoiceService` still has its own copy of the party/line logic | **Not changed**, to avoid touching working invoice code. Refactor to `TaxDocumentSupport` once tests pass |
| 9 | Info | Credit note does not automatically restore stock | Deliberate: credit notes are also used for price corrections. Use a stock IN movement for returns |
| 10 | Info | JWT is stored in `localStorage` | Acceptable for MVP. Move to httpOnly cookie + CSRF before launch |
| 11 | Info | Lists are paginated client-side | Fine to a few thousand rows. Server-side paging is a recommended next step |

---

## 2. PDF requirement compliance (section by section)

Legend: ✅ implemented · 🟡 partial · ❌ not yet · ➖ future feature per spec (not MVP)

### 3.1 Sheet
| Requirement | Status | Notes |
|---|---|---|
| Create, open/edit, rows/columns, formatting, fonts, colours, bold/italic, alignment, borders, merge, formulas, multiple sheets, sort/filter, copy/paste/fill | ✅ | Provided by the Univer sheets-core preset |
| Import/export XLSX | 🟡 | Values, formulas, merges and column widths. **Cell styles are not carried** (licensing decision, spec section 6) |
| Export CSV, download locally | ✅ | |
| Draft recovery (IndexedDB) | ✅ | |
| Charts, pivots, conditional formatting… | ➖ | Future per spec |

### 3.2 Writer
| Requirement | Status |
|---|---|
| Create, rich text, fonts/sizes, B/I/U, alignment, headings, lists, tables, images, hyperlinks, margins | ✅ |
| Export DOCX | ✅ (built in browser with `docx`) |
| Export PDF | 🟡 Via the browser print dialog ("Save as PDF") |
| Headers/footers, page numbers, track changes… | ➖ Future |

### 3.3 PDF
| Requirement | Status |
|---|---|
| View, navigate, zoom, search, download, rotate, delete, reorder, merge, split | ✅ |
| Basic annotations | ❌ Next item for the PDF module |

### 4.1 GST invoice - ✅ all items
Business profile/GSTIN, customer, numbering per financial year (≤16 chars), descriptions, qty/price, discounts, taxable value, CGST/SGST, IGST, totals with round-off, payment status, PDF (print), history, duplicate, credit note.

### 4.2 Quotations - ✅ all items (new)
Create/edit (draft and sent only), customer details, product and service lines, tax and discount calculations identical to invoices, PDF (print), status tracking (Draft → Sent → Accepted/Rejected; Expired is shown automatically after the valid-until date), **convert accepted quotation to invoice** (copies lines, posts stock OUT, links both documents, locks the quotation).

### 4.3 Inventory - ✅
Product master, **categories (new)**, SKU/barcode, opening stock, inward, outward, adjustments, balance computed from the transaction ledger, low-stock alerts plus a "low stock" filter, movement history, Excel export, and a stock valuation report (new).

### 4.4 Sales & expenses - ✅
Daily sales, cash/digital split, expense categories, daily summary, **monthly trend report (new)**, profit, Excel export, print.

### 4.5 Purchases & suppliers - ✅ (new)
Supplier master, purchase records and items, supplier bill number (duplicates blocked per supplier), input GST split (CGST/SGST vs IGST by supplier state), stock IN, latest purchase price updated, supplier payments (partial/full), outstanding per supplier, purchase history per supplier, cancel (reverses stock, only if unpaid).

### 4.6 Attendance - ✅ (new)
Employee master, daily marking (Present/Absent/Leave/Half-day, "All present" shortcut, no future dates), monthly register grid with counts, Excel export.

### 4.7 Salary - ✅ (new) · statutory review pending
Salary details per employee, monthly records generated from attendance, advances and deductions, payment records (partial/full), payment status, monthly salary report (Excel/print).
Rule: `gross = salary × (days − absent − 0.5×half-days − days before joining) ÷ days`; leave is paid; unmarked days count as present. **PF/ESI/PT/TDS are not computed**, as required by spec 4.7 ("review against Indian law before release").

### 5. Application structure
| Item | Status |
|---|---|
| Public site: Home, Pricing, Sign in | ✅ |
| Public site: Products/Features/Templates/About/Contact pages | ❌ Home covers products and features. The other pages are not built yet |
| Workspace navigation | ✅ Regrouped: Workspace · Office · Sales · Purchases & Stock · Accounts · People · Account |
| My Documents, Recent Files, Templates, Settings | ❌ Depend on cloud documents (Phase 4) |
| Local-first no-registration workflow | ✅ |

### 7/9/13. Architecture, auth, security
| Requirement | Status |
|---|---|
| Editing runs in the browser, works without backend | ✅ |
| Business data isolated by business | ✅ Every endpoint |
| Google ID token verified (issuer/audience/expiry), `sub` as identity key | ✅ (needs client ID) |
| Spring Security, token expiry | ✅ |
| Role-based access | 🟡 Roles stored (OWNER/ADMIN/STAFF) and enforced on business profile edits. No team-invite UI yet |
| Validation, SQL injection prevention | ✅ Bean Validation; JPA/parameterised JDBC only |
| Rate limiting | ✅ NGINX (`/api/auth` 20 r/min, `/api` 20 r/s) |
| Audit logging | ✅ Invoices, quotations, purchases, payments, stock, sales/expenses, attendance, salary |
| Avoid unrestricted deletion of invoices/stock | ✅ Cancel/adjust only; purchases the same |
| Account deletion & data export | ❌ |
| Payment webhooks, entitlements (section 10) | ❌ Phase 4 |
| Backups | ❌ Ops task: `pg_dump` cron + a tested restore (section 9 below) |

### 11. Database - ✅
All spec tables exist (V1). V3 adds columns and indexes for the new modules (additive, no destructive changes).

---

## 3. Features implemented in this release

**Backend (new packages):** `quotation`, `purchase`, `hr`, `report`, plus `inventory` categories and `invoice/TaxDocumentSupport`.
**Frontend (new pages):** Quotations (list/form/view), Suppliers, Purchases (list/form/view), Employees, Attendance, Salary, Reports.
**Shared UI:** `LineItemsEditor` + `TaxTotals` (GST line entry), `TaxDocumentPrint` (A4 print layout), `Pager`/`usePaged`/`useSort`, `lib/exporting.ts` (Excel/CSV).
**Improved:** Products (categories, category and low-stock filters, pagination, export), Dashboard quick actions, sidebar grouping.
**Tooling:** `scripts/smoke_test.py` (E2E tests), `scripts/seed_sample_data.py` (now also adds 8 suppliers and 10 employees).

## 4. Database changes (`V3__quotations_purchases_hr.sql`)
- `do_quotations` + customer GSTIN/address, supply type, subtotal/discount/CGST/SGST/IGST/round-off, created_by. `do_quotation_items` + unit, taxable value, tax split.
- `do_purchases` + CGST/SGST/IGST, payment_status, status, created_by. `do_purchase_items` + HSN, unit, taxable value, tax amount.
- `do_employees` + employee_code (unique per business), email.
- `do_salary_records` + base salary, days in month, absent/payable days, amount paid, notes.
- New indexes on quotations, purchases, suppliers, supplier payments, employees, attendance, salary and product category.

Flyway applies V3 automatically on backend start. Existing data is untouched.

## 5. API changes (all under `/api/businesses/{businessId}`)

| Method | Path | Purpose |
|---|---|---|
| GET/POST | `/product-categories` · PUT `/{id}` | Categories |
| GET/POST | `/quotations` · GET/PUT `/{id}` | Quotations |
| POST | `/quotations/{id}/status` | `{status: DRAFT/SENT/ACCEPTED/REJECTED}` |
| POST | `/quotations/{id}/convert` | → `{invoiceId, invoiceNumber}` |
| GET/POST | `/suppliers` · PUT `/{id}` · GET `/{id}/payments` | Suppliers with totals and outstanding |
| GET/POST | `/purchases[?supplierId]` · GET `/{id}` | Purchases |
| POST | `/purchases/{id}/payments`, `/purchases/{id}/cancel` | |
| GET/POST | `/employees` · PUT `/{id}` | Employees |
| GET/PUT | `/attendance?date=` | Daily attendance (upsert) |
| GET | `/attendance/summary?month=YYYY-MM` | Monthly register |
| GET | `/salaries?month=` · POST `/salaries/generate?month=` | Salary register |
| PUT | `/salaries/{id}` · POST/GET `/salaries/{id}/payments` | Adjustments and payments |
| GET | `/reports/gst-summary?from&to`, `/reports/receivables`, `/reports/payables`, `/reports/stock-valuation`, `/reports/monthly` | Reports |
| (changed) | `POST/PUT /products` | Accepts optional `categoryId` |

## 6. Known gaps and remaining issues

1. **Not yet compiled or run.** Expect a few small compile or runtime fixes, most likely in Univer (`SheetEditor.tsx`) and possibly Hibernate mappings for the new tables.
2. Sheet XLSX cell styles are not preserved. This needs the editor licensing decision.
3. PDF basic annotations are not implemented.
4. Subscriptions and payments (Razorpay/Cashfree webhooks, entitlements) are Phase 4.
5. Cloud documents, My Documents, Recent Files and Templates are Phase 4.
6. Team members/invitations UI and fine-grained permissions (STAFF currently has full access within a business).
7. Account deletion and personal data export.
8. Public pages: Templates, About, Contact, privacy policy and terms.
9. GST: no e-invoice (IRN/QR), e-way bill, GSTR-1/3B JSON, cess, reverse charge or composition scheme. The GST report is a management summary.
10. Payroll statutory deductions (PF/ESI/PT/TDS).
11. Server-side pagination for very large datasets.
12. `InvoiceService` refactor onto `TaxDocumentSupport` (behaviour unchanged, duplication only).

## 7. Recommended additional features (prioritised)

| Priority | Feature | Why |
|---|---|---|
| P1 | Team members and roles (invite by email, Staff cannot edit profile, cancel invoices or see salary) | Spec 9.3/13; real shops have staff |
| P1 | Payment reminders: overdue receivables list with a WhatsApp/email message template | Cash flow is the top pain point for SMEs |
| P1 | Automated nightly `pg_dump` to object storage plus a documented restore | Spec 7.1/8.4 "from the beginning" |
| P2 | GSTR-1 JSON / Excel export from invoices | Saves CA time; builds on the HSN summary |
| P2 | Barcode scan (camera) in invoice/purchase line entry; QR (UPI) on invoice | Cheap to add; high value at the counter |
| P2 | Cash & bank book (opening balance, every receipt and payment) | Consolidates invoice, supplier and salary payments |
| P2 | Excel/CSV import for products and customers (column mapping) | Onboarding speed |
| P3 | Multi-branch / warehouse stock (`do_warehouses` already exists) | Growth plan |
| P3 | CRM-lite: customer notes, follow-up dates, quotation pipeline view | Builds on quotations |
| P3 | Notifications (low stock, overdue invoices, unpaid salary) | |

## 8. Testing

### 8.1 What has been done
- **Static review** of every new file for compile-level issues (imports, types, Spring/JPA conventions, SQL syntax).
- **Unit tests** (existing): `GstCalculatorTest`, covering intra/inter-state GST, rounding, discount validation and financial year. Run with `cd backend && mvn test`.
- **No code has been executed in this environment**, so there are **no actual results yet**.

### 8.2 How to produce the real test report (about 2 minutes)
```bash
# after rebuilding (section 9)
python scripts/smoke_test.py --base-url http://localhost:8089 --report docs/TEST_REPORT.md
```
This creates its own uniquely named test records and checks:

| Area | What is verified |
|---|---|
| Auth/security | config, dev login, invalid JWT → 401, other business → 404, invalid GSTIN → 400 |
| Inventory | opening stock, adjustment −3, stock in +3, movement history count, category create |
| Quotation | taxable 1900, CGST 171 / SGST 171, total 2242, number format, convert blocked until accepted, convert → invoice total 2242, stock −2, status CONVERTED and linked |
| Invoice | inter-state IGST 180 / total 1180, number ≤ 16 chars, partial → PARTIAL, overpayment → 400, full → PAID, credit note numbering, cancel restores stock |
| Purchase | inter-state input IGST 900 / total 5900, stock +10, duplicate bill → 409, supplier outstanding 5900, payment → PAID, purchase price updated |
| Finance | sale and expense appear in the summary, delete → 204 |
| Attendance | future date → 400, monthly counts |
| Salary | gross = 30000 × payable/days (exact), net after advances and deductions, payment → PAID |
| Reports | all 5 reports respond; GST output and input include the test amounts |

### 8.3 Manual UI checklist (browser)
Sign in as demo → Quotations: create → Print → Mark accepted → Convert → opens invoice. Purchases: record bill → stock increases on Products. Attendance: mark today → Monthly register → Export. Salary: Generate → add advance → Pay. Reports: each tab → Export Excel. Products: category filter, low-stock filter, paging. Check on a phone-width window as well.

## 9. Run and deploy

```bash
# on the server, in the project folder (your ports: backend 8089, frontend 3001)
docker compose up -d --build              # Flyway applies V3 automatically
docker compose logs backend --tail 80     # expect "Successfully applied 1 migration ... v3" and "Started DigitalOfficeApplication"
python scripts/seed_sample_data.py --base-url http://localhost:8089   # adds suppliers + employees (skips existing)
python scripts/smoke_test.py --base-url http://localhost:8089 --report docs/TEST_REPORT.md
```
Back up before upgrading: `docker compose exec postgres pg_dump -U digitaloffice digitaloffice > backup_$(date +%F).sql`.
Production checklist: `DEV_LOGIN_ENABLED=false`, long random `JWT_SECRET`, `GOOGLE_CLIENT_ID`, HTTPS (Cloudflare / Let's Encrypt), nightly `pg_dump` with a tested restore, separate staging `.env`.
