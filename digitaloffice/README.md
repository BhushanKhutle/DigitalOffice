# DigitalOffice.work

Your Complete Digital Office: browser-based Sheet, Writer and PDF tools (local-first, no sign-up) plus GST invoicing, stock, and sales/expense records for small businesses.

Built from *Product Solution & Technical Architecture Document v2.0 (3 Jan 2026)*.

| Layer | Technology |
|---|---|
| Frontend | React 18 + TypeScript + Vite 6, Tailwind CSS 4 |
| Sheet | Univer (`@univerjs/presets`) + SheetJS for XLSX/CSV import/export |
| Writer | Tiptap (ProseMirror) + `docx` for DOCX export + `mammoth` for DOCX import |
| PDF | PDF.js (view/search) + pdf-lib (rotate/delete/reorder/merge/split) |
| Backend | Java 21 + Spring Boot 3.4, Spring Security, JPA, Flyway |
| Auth | Google Identity Services -> backend verifies ID token -> DigitalOffice JWT |
| Database | PostgreSQL 16 |
| Runtime | Docker Compose, NGINX |

---

## 1. Quick start (Docker, about 5 minutes)

Prerequisites: Docker Desktop.

```bash
cp .env.example .env          # Windows: copy .env.example .env
docker compose up --build
```

Open http://localhost:3000.

- **Sheet / Writer / PDF** work immediately, with no sign-in.
- **Sign in**: click **Continue as Demo User** on `/login`. This opens the pre-filled business **Demo Traders** (Mumbai, GSTIN 27AAPFD1234A1Z5) with 3 customers, 5 products with opening stock, 2 invoices (one intra-state and paid, one inter-state to Gujarat and unpaid), plus sample sales and expenses.
- The demo data is created automatically the first time the backend starts with `DEV_LOGIN_ENABLED=true` (`backend/.../demo/DemoDataSeeder.java`). To reset it, run `docker compose down -v` (this wipes the database) and start again.
- You can also sign in as any other test email using the form below the demo button. A new test user starts with an empty **Business Profile** setup.

Services: frontend http://localhost:3000, API http://localhost:8081 (inside Docker it still listens on 8080), Postgres localhost:5432 (`digitaloffice`/`digitaloffice`). Host ports can be changed in `.env` (`FRONTEND_HOST_PORT`, `BACKEND_HOST_PORT`, `POSTGRES_HOST_PORT`).

## 2. Local development (hot reload)

Prerequisites: JDK 21, Maven 3.9+, Node 20+ (22 recommended), Docker (for Postgres only).

```bash
# 1) database
docker compose up -d postgres

# 2) backend  (http://localhost:8080)
cd backend
mvn spring-boot:run
#   run unit tests:  mvn test

# 3) frontend (http://localhost:5173) - proxies /api to :8080
cd frontend
npm install
npm run dev
#   type-check:  npm run typecheck
```

There is no Maven wrapper in the repo (it could not be generated here). Run `mvn -N wrapper:wrapper` once in `backend/` to add `mvnw` if you want one.

> Behind a corporate proxy? Configure npm (`npm config set proxy ...`) and Maven (`~/.m2/settings.xml`) first. The `xlsx` package is installed from `cdn.sheetjs.com` (the official source; the npm-registry copy is outdated and has known vulnerabilities), so that host must be reachable.

## 3. Enabling Google Sign-In

1. Google Cloud Console -> APIs & Services -> Credentials -> **Create OAuth client ID** -> *Web application*.
2. Authorised JavaScript origins: `http://localhost:3000`, `http://localhost:5173`, and later `https://digitaloffice.work`.
3. Put the client ID in `.env` as `GOOGLE_CLIENT_ID=...` and restart the backend.

The frontend reads the client ID from `GET /api/auth/config`, so no frontend rebuild is needed.

Flow (as per section 9 of the spec): GIS button -> ID token -> `POST /api/auth/google` -> backend verifies signature, issuer, audience and expiry -> finds or creates user keyed on Google `sub` (never email) -> returns a DigitalOffice JWT.

**Before staging/production:** set `DEV_LOGIN_ENABLED=false` and a long random `JWT_SECRET`.

---

## 4. What is implemented

### Office (no login, files never leave the browser)
- **Sheet**: Univer grid (formulas, formatting, merge, multiple sheets, sort/filter, copy/paste/fill). Open XLSX/XLS/ODS/CSV, download XLSX, export the active sheet as CSV. Autosaves a draft to IndexedDB every 10 s and recovers it on reload.
- **Writer**: A4 page editor with fonts, sizes, colour, bold/italic/underline/strike, headings, alignment, bullet/numbered lists, quotes, links, images, tables (add/delete rows and columns, merge), horizontal rules, and page margins. Opens DOCX/HTML/TXT. Exports DOCX (built in the browser), PDF (via the print dialog) and HTML. Draft autosave.
- **PDF**: open, page thumbnails, navigation, zoom, text search, rotate, delete, reorder, merge (add more PDFs), extract selected pages, split by ranges (`1-3, 4-6`), and download.

### Business tools (login required, data isolated per business)
- **Business profile**: GSTIN validation, state, address, bank details, invoice prefix. Multiple businesses per user.
- **Customers**: master with GSTIN and place of supply.
- **GST invoices**: intra-state CGST+SGST / inter-state IGST, line discounts, rounding, server-side calculation, gap-free numbering per financial year (`INV/26-27/0001`, ≤16 chars), printable / Save-as-PDF invoice, payment recording (partial/paid), duplicate invoice, full credit note, cancel (restores stock). Invoices are never hard-deleted.
- **Products & stock**: product master with SKU, barcode, HSN/SAC and GST rate; opening stock, inward/outward, signed adjustments; balance = sum of movements (transaction ledger); low-stock alerts; movement history. Invoicing a product automatically posts stock OUT.
- **Sales & expenses**: daily sales by payment mode (cash vs digital), expense categories, date-range summary with profit, export to Excel, print.
- **Dashboard**: month-to-date invoiced, receivables, sales, low-stock list.
- **Plans**: plan/feature catalogue seeded from the spec (`/pricing`, `/app/subscription`).
- **Audit log** (`do_audit_logs`) for invoices, payments, stock movements, sales and expenses.

### Database
`V1__init_schema.sql` creates **all** tables listed in section 11 of the spec (core, GST, inventory, finance, HR) with FKs, indexes, `created_at`/`updated_at` and `business_id` isolation. Tables for quotations, purchases/suppliers, attendance and salary already exist; their APIs and screens are next.

## 5. Not yet implemented (roadmap)

> **Release 0.2.0:** Quotations, Purchases & Suppliers, Attendance, Salary, Reports and Product categories are now implemented. See `docs/AUDIT_AND_COMPLIANCE_REPORT.md` for the full requirement-by-requirement status, API list and test plan, and run `scripts/smoke_test.py` for automated end-to-end checks.

| Spec item | Status / next step |
|---|---|
| Payroll statutory deductions (PF/ESI/PT/TDS) | Salary register is in place. Statutory rules need a legal review, as the spec notes. |
| PDF basic annotations | Next item for the PDF module. |
| Payments & subscriptions (Phase 4) | Razorpay/Cashfree order -> checkout -> **webhook with signature verification** -> activate `do_subscriptions`. Add server-side entitlement checks (never trust the frontend). |
| Cloud documents (12.2) | `do_documents`/`do_document_versions` exist. Add S3-compatible storage with presigned URLs and quotas. |
| PDF annotations, Writer headers/footers/page numbers, Sheet charts | Future-feature lists in section 3. |
| Account deletion & data export (9.2) | Add `DELETE /api/auth/me` and a JSON/ZIP export. |
| Team members / roles UI | `do_business_users.role` and `BusinessAccessService.requireRole` are in place. |

## 6. Known limitations - please read

- **Sheet XLSX fidelity**: import/export carries values, formulas, merges and column widths, **but not cell styles** (fonts, colours, borders, number formats). Univer's own high-fidelity XLSX exchange is a server-side/commercial component. Decide this as part of the **editor licensing review** in section 6 of the spec before promising Excel compatibility. Formulas that Univer stores as shared formulas may be exported as their calculated value.
- **Univer version**: pinned to `^0.5.0`. Univer's API moves quickly. If `npm install` resolves something incompatible, pin an exact 0.5.x version. All Univer calls are in `SheetEditor.tsx`.
- **Writer DOCX**: export covers the elements the editor supports. Import goes through mammoth, which simplifies complex Word layouts. Test with representative business documents (spec risk table).
- **Writer PDF export** uses the browser print dialog ("Save as PDF").
- **GST rules** are deliberately simple: no cess, reverse charge, composition, SEZ/export or e-invoicing (IRN/QR). Tax-rate slabs in `V2__seed_reference_data.sql` and `src/lib/states.ts` must be **verified with a CA** against current notifications.
- **JWT in localStorage**: simple and works with Cloudflare Pages on a separate origin. Harden with a strict CSP, or move to httpOnly cookies + CSRF protection, before launch.
- **Not tested end-to-end.** This codebase was written without being compiled or run. Expect a few small fixes on the first `mvn package` / `npm run dev`, mainly around third-party library versions.

## 7. Project layout

```
digitaloffice/
├─ docker-compose.yml          postgres + backend + frontend(nginx)
├─ .env.example
├─ backend/                    Spring Boot (Java 21)
│  ├─ pom.xml, Dockerfile
│  └─ src/main/java/work/digitaloffice/
│     ├─ auth/        Google token verification, /api/auth/*
│     ├─ security/    JWT service + filter, Spring Security config
│     ├─ user/        users + login identities
│     ├─ business/    business profile, membership, access checks
│     ├─ customer/    customer master
│     ├─ inventory/   products, stock movement ledger
│     ├─ invoice/     GST calculator, numbering, invoices, credit notes, payments
│     ├─ finance/     sales, expenses, summary
│     ├─ plan/        plan catalogue
│     └─ common/      base entity, errors, audit, validation
│  └─ src/main/resources/db/migration/   V1 schema, V2 seed data
└─ frontend/                   React + TS + Vite
   ├─ nginx.conf, Dockerfile
   └─ src/
      ├─ editors/sheet|writer|pdf   local-first office editors
      ├─ pages/                     public site + /app business workspace
      ├─ components/                layout + UI kit
      └─ lib/                       api client, auth, business context, GST preview, formats
```

## 8. API overview

All business endpoints are under `/api/businesses/{businessId}/...` and require `Authorization: Bearer <jwt>`. Non-members get 404.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/auth/config` | Sign-in options (public) |
| POST | `/api/auth/google` | `{credential}` -> `{token,user}` |
| POST | `/api/auth/dev-login` | Dev only |
| GET | `/api/auth/me` | Current user |
| GET/POST | `/api/businesses` | My businesses / create |
| GET/PUT | `/api/businesses/{id}` | Profile |
| GET/POST/PUT | `.../customers[/{id}]` | Customers |
| GET/POST/PUT | `.../products[/{id}]` | Products (+ stock balance) |
| GET | `.../products/{id}/movements` | Stock history |
| POST | `.../stock-movements` | OPENING / IN / OUT / ADJUSTMENT |
| GET/POST | `.../invoices` | List / create |
| GET | `.../invoices/{id}` | Detail with items |
| POST | `.../invoices/{id}/payments` | Record payment |
| POST | `.../invoices/{id}/credit-note` | Full credit note |
| POST | `.../invoices/{id}/cancel` | Cancel + reverse stock |
| GET/POST/DELETE | `.../finance/sales`, `.../finance/expenses` | Cash book |
| GET/POST | `.../finance/expense-categories` | Categories |
| GET | `.../finance/summary?from&to` | Totals, daily, by category |
| GET | `/api/plans` | Plan catalogue (public) |
| GET | `/actuator/health` | Health check |

## 9. Deployment (per section 8 of the spec)

- **Frontend -> Cloudflare Pages**: build command `npm run build`, output `dist`, env `VITE_API_BASE_URL=https://api.digitaloffice.work`. Add a SPA fallback (`_redirects`: `/* /index.html 200`).
- **Backend + Postgres -> DigitalOcean VPS (Bangalore)**: `docker compose up -d postgres backend` behind NGINX/Cloudflare with HTTPS. Set `CORS_ALLOWED_ORIGINS` to the Pages domain.
- Turn on automated Postgres backups (`pg_dump` cron or a managed DB) and **test a restore** before launch.
- Keep a separate staging environment with its own `.env`.
