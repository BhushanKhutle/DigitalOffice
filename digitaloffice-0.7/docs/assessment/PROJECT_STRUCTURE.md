# DigitalOffice 0.5.0 - Project Structure

> **P0 VERIFIED ON DEV - 11 Dec 2026.** Server copy: `~/digitaloffice-0.6` (git branch `p0-security-stability`), fresh database (old 0.5 data removed by the user). Later fix: `frontend/src/components/BarcodeScanBar.tsx` (barcode Add submitted the invoice form).
>
> **P0 update - 0.6.0-p0 (11 Dec 2026).** New files: `backend/.../config/ProductionSafetyCheck.java`, `common/RequestIdFilter.java`, `common/BusinessDates.java`, `invoice/CreditNoteCalculator.java`, `db/migration/V8__p0_credit_notes_permissions_stock.sql`, 3 unit tests under `backend/src/test`, `frontend/src/components/CreditNoteDialog.tsx`, `frontend/nginx-tls.conf`, `docker-compose.tls.yml`, `scripts/make-selfsigned-cert.sh`, `scripts/upgrade.sh`, `docs/p0/P0_PLAN.md`, `docs/RELEASE_0.6.0-p0.md`. Full list of modified files: `docs/RELEASE_0.6.0-p0.md`. Nothing has been built or executed.

Assessment date: 10 Dec 2026. Read-only review; no code was changed.

## Scope and method (please read)
- Reviewed: the delivered source tree `digitaloffice/` (latest copy, includes the 0.5.0 hotfixes for `scanPath` and Excel import update).
- **Not reviewed:** the copy on the server `sidcpprpsjwl01:/…/digitaloffice-new` and your real `.env`. You changed ports, and `nginx.conf` was re-created there by hand, so the server may differ from this copy. Findings about configuration show the repository defaults.
- **Nothing was executed** in this assessment: no build, no `mvn test`, no `npm run typecheck`, no smoke test. Test status comes from results you reported: 47/47 smoke checks on 0.2.0 and a visual OK on the document layout. 0.3.0 to 0.5.0 have **no reported test run**.
- Requirement source: *Product Solution & Technical Architecture Document v2.0* (the PDF).

## Repository layout
```
digitaloffice/
├─ docker-compose.yml          postgres:16-alpine, backend (Spring Boot), frontend (NGINX + React build)
├─ .env.example                ports, DB creds, JWT, Google client id, DEV_LOGIN_ENABLED, CORS
├─ README.md
├─ backend/                    Java 21, Spring Boot 3.4.5, Maven (no wrapper), Flyway
│  ├─ Dockerfile               maven build (-DskipTests) -> eclipse-temurin:21-jre, non-root user
│  ├─ pom.xml                  version 0.5.0-SNAPSHOT
│  └─ src/main/java/work/digitaloffice/
│     ├─ auth/          AuthController (google, dev-login, me, config), GoogleTokenVerifierService
│     ├─ security/      SecurityConfig (stateless, CORS), JwtService (HS256), JwtAuthFilter, CurrentUser
│     ├─ user/          User, AuthIdentity (+repos), UserService (find-or-create by provider+subject)
│     ├─ business/      Business, BusinessUser, BusinessController (+document-settings),
│     │                 BusinessAccessService (isolation + roles), TeamService/TeamController (invites)
│     ├─ customer/      Customer, CustomerController (+import)
│     ├─ inventory/     Product, ProductCategory, StockMovement, StockService, InventoryController (+import, lookup)
│     ├─ invoice/       Invoice(+Item), InvoiceService, GstCalculator, DocumentNumberService, TaxDocumentSupport, DTOs
│     ├─ quotation/     Quotation(+Item), QuotationService/Controller (status, convert)
│     ├─ purchase/      Supplier, Purchase(+Item), PurchaseService/Controller (payments, cancel)
│     ├─ finance/       Sale, Expense, ExpenseCategory, FinanceController (summary)
│     ├─ hr/            Employee, SalaryRecord, HrService/HrController (attendance via JDBC, salary)
│     ├─ report/        ReportController (GST summary, GSTR-1 lines, receivables, payables, stock, monthly, unpaid)
│     ├─ document/      DocumentService/Controller (cloud files in Postgres bytea, versions, quota)
│     ├─ plan/          PlanController (read-only plan catalogue)
│     ├─ demo/          DemoDataSeeder (runs when DEV_LOGIN_ENABLED=true)
│     └─ common/        BaseEntity, ApiException, GlobalExceptionHandler, AuditService, Validation, ImportResult
│  ├─ src/main/resources/application.yml
│  ├─ src/main/resources/db/migration/   V1..V7 (Flyway)
│  └─ src/test/java/…/GstCalculatorTest.java   (only unit test)
├─ frontend/                   React 18, TypeScript 5.6, Vite 6, Tailwind 4
│  ├─ Dockerfile               node:22 `npm install` (no lockfile) -> nginx:1.27-alpine
│  ├─ nginx.conf               SPA, /api proxy, rate limits, .mjs MIME
│  ├─ package.json             no package-lock.json committed
│  └─ src/
│     ├─ App.tsx               routes (public, editors, /app workspace)
│     ├─ lib/                  api (fetch + JWT in localStorage), auth, business (role), types, gst, gstr1,
│     │                        docSettings, fileStore (IndexedDB + cloud), fileExport, exporting, files, format, states
│     ├─ components/           AppLayout, PublicLayout, EditorShell, ErrorBoundary, LineItemsEditor, TaxDocumentPrint,
│     │                        ImportDialog, BarcodeScanBar, SaveDialog, Menu, Pager, ui (design primitives)
│     ├─ editors/sheet|writer|pdf   Univer, Tiptap + docx/mammoth, PDF.js + pdf-lib (+annotations)
│     └─ pages/                Home, Pricing, Login, MyFiles, app/* (25 workspace pages)
├─ scripts/   backup.sh, restore.sh (--test), seed_sample_data.py, smoke_test.py (~80 API checks)
└─ docs/      AUDIT_AND_COMPLIANCE_REPORT.md (0.2.0), RELEASE_0.3.0/0.4.0/0.5.0.md, assessment/ (this)
```

## Runtime topology (current server)
```
browser ──http──> :3009 frontend NGINX ──/api──> backend:8080 (Docker network) ──> postgres:5432
                   (rate limits apply)     ↑
direct  ──http──> :8181 backend  ──────────┘   (published on 0.0.0.0, bypasses NGINX)
direct  ──tcp───> :5432 postgres                (published on 0.0.0.0)
```
No HTTPS, no Cloudflare, no staging environment, no CI.

## Size (approximate)
- Backend: ~75 Java files, 7 migrations, 1 unit-test class.
- Frontend: ~70 TS/TSX files, 25 workspace pages, 3 editors.
- No `.github/` workflows.

## Module dependencies (backend)
- `invoice` ← `quotation` (convert uses `InvoiceService.create`), ← `demo`.
- `inventory.StockService` ← `invoice`, `purchase`, `inventory` import.
- `invoice.TaxDocumentSupport` ← `quotation`, `purchase`. `InvoiceService` still has its own copy of the party/line logic.
- `business.BusinessAccessService` ← every business-scoped controller/service (data isolation point).
- `business.TeamService` ← `auth.AuthController` (accepts invites on sign-in).
- `report` reads all transactional tables with JDBC (no service layer).
