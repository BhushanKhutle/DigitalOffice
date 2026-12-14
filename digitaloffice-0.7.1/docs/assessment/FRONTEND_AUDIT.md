# Frontend Audit - DigitalOffice 0.5.0

> **P0 VERIFIED ON DEV - 11 Dec 2026:** the type-checked production build succeeded; browser checks passed (credit note dialog, Partly/Fully credited badges + Outstanding column, owner negative-stock prompt, Team "Staff access to financials" toggle). Extra fix found during testing: the barcode scan bar's nested `<form>` submitted the whole invoice form, so **Add** reloaded the page instead of adding the item. Fixed in `components/BarcodeScanBar.tsx` and verified by the user. Camera scanning over HTTPS: deferred, not tested.
>
> **P0 update - 0.6.0-p0 (11 Dec 2026).** "Code done, not tested" = written, NOT type-checked or built yet.
>
> | # | P0 status | What changed |
> |---|---|---|
> | F1 | Code done, not tested | `npm run build` = `tsc --noEmit && vite build`; the Docker build fails on type errors. (`build:nocheck` kept for emergencies.) **The first type-checked build may surface existing type errors that were hidden before.** |
> | F2 | Partly | Dockerfile uses `npm ci` when the lockfile exists; you must generate and commit `frontend/package-lock.json`. |
> | F3 | Open (P2) | |
> | F9 | Code done, not tested | Server "today" is now Asia/Kolkata, matching Indian browsers. |
> | F14 | Code done, not tested | Camera scanning works once the site runs on HTTPS (TLS overlay). |
> | New | Code done, not tested | Credit note dialog (per-line quantities, reason, optional restock, duplicate-safe request id); invoice list/view show credited amount, Partly/Fully credited, outstanding from the server. |
> | New | Code done, not tested | Staff without financial permission: Purchases and Reports hidden in navigation and dashboard, no cost price field/column, no supplier balances, no profit cards. Team page: owner toggle. The backend enforces all of this independently (403). |
> | New | Code done, not tested | Negative stock: owner gets a prompt for a mandatory reason on 409 (stock movement, purchase cancel); history shows "Owner override: reason". |

Static review of `frontend/`. Nothing was built or run for this report.

## Summary
The React + TypeScript + Vite SPA is structured sensibly: lazy-loaded pages and editors, shared UI primitives, per-page error boundaries, and a single API client. The main risks are **no type-checking in the build** (this let the `scanPath` crash reach your server), **no lockfile** (builds aren't reproducible), and **JWT in localStorage with no CSP**. Lists use client-side pagination over full datasets, which is fine for a few thousand rows.

## Findings

| # | Severity | Area | Finding | Evidence |
|---|---|---|---|---|
| F1 | **High** | Build | `npm run build` = `vite build` only. TypeScript errors are **not** checked, so undefined variables/props ship to production (happened: `scanPath is not defined`). | `package.json` scripts; `typecheck` exists but nothing runs it |
| F2 | **High** | Build | No `package-lock.json`. The Dockerfile runs `npm install` with `^` ranges, so every build can pull different versions of Univer, Tiptap, pdfjs, docx. Univer in particular changes API between minors. | `frontend/` file list; `Dockerfile` |
| F3 | **High** | Security | JWT stored in `localStorage` and no Content-Security-Policy on the SPA. Any XSS = token theft (12 h validity). | `lib/api.ts` `tokenStore`; `nginx.conf` has no CSP |
| F4 | Medium | Quality | Duplicated line-item logic: `InvoiceForm.tsx` has its own line editor/stock cell; Quotation/Purchase use `LineItemsEditor`. Fixes must be made twice (the barcode/stock code is already duplicated). | `InvoiceForm.tsx` vs `components/LineItemsEditor.tsx` |
| F5 | Medium | Performance | Invoice/quotation/purchase forms load **all** products and customers; lists (invoices, products, customers) load everything and paginate in the browser. OK to ~2-5k rows, slow beyond. | `api(biz('/products'))` in forms |
| F6 | Medium | UX | Product **deactivate** is not available in the UI (backend accepts `active`, the form has no field). Customers and suppliers cannot be deactivated or deleted. | `Products.tsx` `ProductForm` |
| F7 | Medium | UX | No user **Settings** page, no account deletion or data export, no **Templates**, **About**, **Contact**, **Privacy policy** or **Terms** pages (spec 5.1, 5.2, 9.2, 13). | `App.tsx` routes |
| F8 | Medium | Editors | Sheet XLSX import/export drops cell styles; Writer PDF only via the print dialog; Univer licence review still open (spec 6). | `editors/sheet/xlsxConvert.ts` |
| F9 | Medium | Correctness | Dates: the frontend uses the browser's local date, while the backend uses the server clock (UTC). They disagree between 00:00 and 05:30 IST (see BACKEND B3). | `lib/format.ts isoDate` vs `LocalDate.now()` |
| F10 | Low | UX | Several pages use `window.confirm`, `prompt` and `alert` (rename, delete, category add, PDF text). This works but is inconsistent with the dialogs. | `MyFiles.tsx`, `Products.tsx`, `AnnotationLayer.tsx` |
| F11 | Low | UX | Mobile: the sidebar becomes a `<select>`. Wide tables scroll horizontally; the invoice form needs ~1000 px. Not tested on phones. | `AppLayout.tsx`, `InvoiceForm.tsx` |
| F12 | Low | Bundle | Large chunks (Univer, pdfjs, docx, xlsx) are lazy-loaded per route, which is good. `chunkSizeWarningLimit: 6000` hides size warnings. No bundle-size budget. | `vite.config.ts` |
| F13 | Low | A11y | Most inputs have labels or aria-labels. Colour-only status in the attendance grid; no keyboard shortcuts in tables; focus management in dialogs not handled. | various |
| F14 | Info | Camera barcode scanning needs HTTPS; it won't work on the current `http://10.x` deployment. | `BarcodeScanBar.tsx` |

## Good practices already in place
- Route-level code splitting (`lazy`) for editors and every workspace page.
- `ErrorBoundary` per page; one crash no longer blanks the app.
- Central `api()` with 401 handling and readable error messages.
- Role-aware UI (`isManager`), with the server enforcing the same rules.
- Local-first editors: IndexedDB drafts, files never leave the device unless saved to the cloud.
- Shared print layout (`TaxDocumentPrint`) for all GST documents.

## Classification by area

| Area | Status |
|---|---|
| Routing, layout, navigation | Implemented |
| Auth UI (Google button, dev/demo login) | Implemented; Google **needs testing** (no client ID configured yet) |
| Business pages (invoices to salary, reports, team, reminders) | Implemented; **needs testing** after 0.3.0 to 0.5.0 |
| My Files / Save dialogs | Implemented; **needs testing** |
| Sheet / Writer / PDF editors | Implemented; **needs improvement** (fidelity, licence) |
| Subscription page | **Partially implemented** (display only, no checkout) |
| Settings, account deletion/export, legal pages | **Not implemented** |
| Automated frontend tests | **Not implemented** |
