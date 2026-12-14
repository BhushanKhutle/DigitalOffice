# Feature Completion Matrix - DigitalOffice 0.5.0 vs Spec v2.0

Legend: **I** Implemented · **P** Partially implemented · **N** Not implemented · **T** Needs testing · **Imp** Needs improvement.
"Verified" means you reported it working on the server; everything else is a code review only.

> **P0 VERIFIED ON DEV - 11 Dec 2026** (smoke test 128/128 + browser checks): credit notes, stock rule + override, staff financial visibility, dev login and dates are now **I, verified on dev**. HTTPS stays P (deferred). Barcode scanning in forms: bug fixed and verified (USB/typed; camera needs HTTPS).
>
> **P0 update - 0.6.0-p0 (11 Dec 2026)** - rows changed by P0 (status when written: code done, not tested):
>
> | Feature | New status | Notes |
> |---|---|---|
> | Credit note | I, T | Partial per line, cumulative tracking, duplicate-safe, outstanding/reminders corrected, optional restock |
> | Stock rule | I, T | Applies to all movements; owner override with reason + audit |
> | Reports / profit / purchases visibility | I, T | OWNER/ADMIN by default; owner toggle for staff; backend-enforced |
> | Attendance / dates | I, T | Asia/Kolkata business dates (B3 fixed in code) |
> | Dev/demo login | I, T | Off by default; dev instances only |
> | Rate limiting | P | Backend port no longer reachable from the network, so NGINX limits can't be bypassed |
> | HTTPS | P | TLS overlay ready; certificate + hostname needed |
> | Automated tests | P | 4 unit test classes run in the image build + extended smoke test (P0 checks) |
> | Subscriptions / Razorpay | N | Deliberately not started (P1/P2) |

## Office products (spec 3)

| Feature | Status | Verified | Notes |
|---|---|---|---|
| Sheet: create, edit, formatting, formulas, multi-sheet, sort/filter | I | Partly (opened) | Univer sheets-core |
| Sheet: XLSX import/export | P, Imp | - | Styles lost; licence review open |
| Sheet: CSV export, local download, draft recovery | I, T | - | |
| Writer: rich text, headings, lists, tables, images, links, margins | I, T | - | Tiptap |
| Writer: DOCX export / import | I, Imp | - | Layout fidelity to validate |
| Writer: PDF export | P | - | Print dialog only |
| PDF: view, navigate, zoom, search, rotate, delete, reorder, merge, split | I, T | Worker bug fixed; re-test pending | |
| PDF: basic annotations | I, T | - | Latin-only text |
| No-registration local workflow | I | Yes | |

## Business tools (spec 4)

| Feature | Status | Verified | Notes |
|---|---|---|---|
| Business profile, GSTIN | I | Yes | |
| GST invoice: CGST/SGST/IGST, numbering, discounts (%), payment status, history, print/PDF | I | Yes (0.2.0 checks + layout) | |
| Duplicate invoice | I, T | - | |
| Credit note | P, **Imp** | - | **Repeatable (bug B1)**; original stays outstanding (B2); full credit only |
| Stock check on invoice | I, T | - | New rule |
| Quotations + convert to invoice + status | I | Yes (0.2.0) | |
| Products, categories, SKU/barcode, opening stock, in/out/adjust, ledger, low-stock | I | Yes (0.2.0) | |
| Excel import products/customers | I, T | Partly (update bug fixed) | |
| Barcode scanning | I, T | - | Camera needs HTTPS |
| Sales & expenses, categories, summaries, export | I | Yes (0.2.0) | Profit ignores invoices/purchases (B4) |
| Purchases, suppliers, payments, outstanding | I | Yes (0.2.0) | Purchase page crash fixed, re-test pending |
| Attendance (daily, monthly, export) | I | Yes (0.2.0) | Timezone bug B3 |
| Salary (from attendance, advances, payments, report) | I | Yes (0.2.0) | Statutory deductions N |
| Reports: GST summary, receivables, payables, stock valuation, monthly | I | Yes | Blank-tab bug fixed |
| GSTR-1 Excel | I, T | - | CA validation required |
| Payment reminders (WhatsApp/email links) | I, T | - | |
| Document layout (logo, header, footer) | I | **Yes** | |

## Application structure (spec 5)

| Feature | Status |
|---|---|
| Public: Home, Pricing, Sign in | I |
| Public: Products, Features, Templates, About, Contact | N (Home covers products) |
| Workspace: Dashboard, Sheet/Writer/PDF, Business tools, Business profile, Subscription | I (Subscription display only) |
| My Documents / Recent files | I (My Files + Recent) |
| Templates | N |
| Settings (user) | N |

## Platform / SaaS (spec 7, 9-13)

| Feature | Status | Notes |
|---|---|---|
| Google Sign-In | I, **T** | Never tested with a real client ID |
| Dev/demo login | I | **Must be disabled in prod (S1)** |
| JWT sessions | I, Imp | localStorage, no refresh/revoke |
| Business isolation | I | Every endpoint |
| Roles OWNER/ADMIN/STAFF + invites | I, T | |
| Multiple businesses per user | I | |
| Cloud documents + versions + quota | I, T | Postgres storage |
| Plan catalogue | I | |
| Subscriptions, Razorpay/Cashfree, webhooks | **N** | P2 |
| Feature entitlements (plan limits) | **N** | Everything unlocked |
| Account deletion, data export | **N** | |
| Privacy policy, terms | **N** | |
| Audit log (write) | I | No viewer |
| Rate limiting | P | NGINX only; bypassable via 8181 |
| Backups + restore drill | I, T | Cron/off-site unconfirmed |
| HTTPS, Cloudflare | N | |
| Monitoring | N | |
| CI/CD | N | |
| Automated tests | P | 1 unit test + manual smoke script |

## Totals (business + platform rows above)
- Implemented and verified on server: ~14
- Implemented, needs testing: ~20
- Partial / needs improvement: ~9
- Not implemented: ~12 (mostly SaaS billing, compliance pages, ops)
