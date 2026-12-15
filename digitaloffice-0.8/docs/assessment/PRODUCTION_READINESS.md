# Production Readiness & Roadmap - DigitalOffice 0.5.0

> **P0 COMPLETE FOR DEV - 11 Dec 2026.** Verified on the dev stack: build with unit tests + type check, V1-V8, smoke test 128/128, ports on 127.0.0.1, 4 browser checks. Decision: stay dev-only for now. **Deferred until production** (not tested): production-refusal test, HTTPS/TLS + trusted certificate, Google sign-in (client ID + hostname), new secrets (current ones were shared in chat), `APP_ENV=prod`. **Open, your action:** nightly backup cron + off-site copy. Revised scores (dev): Security 3 (prod items pending), Testing 3, DevOps 2.
>
> **P0 update - 0.6.0-p0 (11 Dec 2026).** P0 code is written on branch `p0-security-stability`. When this update was written, nothing had been built, deployed or tested.
>
> | Item | Status |
> |---|---|
> | P0.1 production profile, P0.2 Google-only invites, P0.3 compose hardening, P0.5 timezone, P0.6 error handler, P0.7 type-check/`npm ci` | Code done, not tested |
> | P0.4 credit notes | Replaced by the approved design: partial credit notes + cumulative tracking (done in code, not tested) |
> | Staff financial permissions (decision 3), negative stock with owner override (decision 4), HTTPS overlay | Code done, not tested (previously P1.5 / P3.1, moved into P0 by your approval) |
> | P0.7 lockfile | **Your action**: generate and commit `package-lock.json` |
> | P0.8 backup cron + off-site | **Your action** |
> | P0.9 smoke test | **Your action**: run the extended smoke test on a dev stack |
> | Payments (Razorpay) | Not started by design (P1/P2) |
> | Hosting (decision 5) | Internal RHEL server for a controlled pilot; DigitalOcean later |
>
> **Pilot blocker that remains:** in production mode the only sign-in is Google, which needs `GOOGLE_CLIENT_ID`, a real hostname (not an IP) and HTTPS with a trusted certificate. Until those exist, use the dev stack (bound to 127.0.0.1) for testing only.

## Verdict
**Ready for an internal pilot on a trusted network: yes, after the P0 items.**
**Ready for paying external customers: no.** Blockers: dev login and default secrets, no HTTPS, credit-note bug, no billing, no legal pages, and untested releases 0.3.0 to 0.5.0.

## Readiness scorecard

| Area | Score (0-5) | Main gap |
|---|---|---|
| Core business features | 4 | Credit-note logic, timezone, profit report |
| Office editors | 3 | XLSX style fidelity, Writer PDF, licence review |
| Security | **1** | Dev login, default secrets, exposed ports, HTTP, token storage |
| Data safety | 2 | Backups not confirmed automated/off-site |
| Testing | **1** | 1 unit test; smoke script manual; 0.3.0-0.5.0 not run |
| DevOps / CI | 1 | No CI, no lockfile, no staging, no log rotation |
| SaaS billing | 0 | Not started |
| Compliance (DPDP, GST) | 1 | No privacy/terms/deletion/export; GSTR-1 unvalidated |
| Observability | 1 | Docker logs only |

## Critical issues list (fix first)
1. **S1/S2** Dev login on by default, so anyone can impersonate any email and accept invites.
2. **S3** Default JWT secret fallback.
3. **S4** Postgres and backend published on all interfaces.
4. **B1** Credit note can be issued repeatedly for one invoice.
5. **O3** Backups: confirm cron + off-site copy.
6. **F1/F2** No type-check in build, no lockfile (runtime crashes, non-reproducible builds).

---

## Prioritised roadmap

### P0 - Security & stability (about 1-2 days) - *do before anyone else uses it*
| # | Item | Type | DB change |
|---|---|---|---|
| P0.1 | Production profile: dev login **off by default**; startup fails if `JWT_SECRET` is missing/default or `POSTGRES_PASSWORD` is default (unless `APP_ENV=dev`); demo seeder only in dev | Backend + compose | No |
| P0.2 | Invites accepted only for Google-verified identities | Backend | No |
| P0.3 | Compose: unpublish postgres/backend ports, `name:` pinned, log rotation, backend health check | DevOps | No |
| P0.4 | Credit notes: one per invoice (until partial credit notes exist); original marked "CREDITED" and excluded from receivables/reminders | Backend + UI | Yes, additive (status value / index) |
| P0.5 | Timezone: run app as `Asia/Kolkata` (`TZ` + `-Duser.timezone`) so dates match Indian business days | DevOps | No |
| P0.6 | Generic 500 handler; stop returning internal exception messages | Backend | No |
| P0.7 | Frontend: commit lockfile, `npm ci`, `typecheck` in the Docker build | DevOps | No |
| P0.8 | Install backup cron + off-site copy; run a restore drill | Ops (you) | No |
| P0.9 | Run the full smoke test on 0.5.0 and fix failures | Test | - |

### P1 - Reliable workflows & testing (about 1-2 weeks)
- P1.1 GitHub repo + Actions CI (typecheck, build, unit tests, image build); staging stack on the same host.
- P1.2 Backend integration tests (Testcontainers Postgres) for invoice / stock / credit note / purchase / salary, plus a **tenant-isolation test** across all endpoints.
- P1.3 Profit & dashboard from invoices + purchases + expenses (B4), clearly labelled.
- P1.4 Reverse a wrongly recorded payment (with audit) (B6).
- P1.5 Stock rule consistency: block manual OUT/adjustment below zero (configurable) (B5).
- P1.6 Response DTOs for Business (no logo in list), Invoice and Product (A1); paginated list endpoints (A6).
- P1.7 Merge invoice line editing into `LineItemsEditor` (F4); product deactivate in UI (F6).
- P1.8 Audit log viewer for owners.

### P2 - SaaS: subscriptions & compliance (about 2-3 weeks)
- P2.1 Razorpay (or Cashfree) orders, checkout, **webhook signature verification**, idempotent activation, subscription events (tables already exist).
- P2.2 Server-side entitlements per plan (e.g. invoice limit on Free, inventory on Business), enforced in services, not the UI.
- P2.3 Account deletion + data export (JSON/Excel zip); retention policy.
- P2.4 Privacy policy, terms, refund policy pages; cookie/consent notice if analytics are added.
- P2.5 Token hardening: CSP, shorter JWT + refresh, logout everywhere.
- P2.6 Cloud files to S3-compatible storage (DigitalOcean Spaces) with the existing `storage_key` scheme.

### P3 - Production deployment & monitoring (about 1 week)
- P3.1 HTTPS via Cloudflare (real-IP config for rate limits), HSTS.
- P3.2 Production host per spec (DO Bangalore), separate from the internal server; automated deploy from CI.
- P3.3 Uptime monitoring + alerting; error tracking; log shipping.
- P3.4 Resource limits and container hardening; load test of invoice and report endpoints.

### P4 - Growth & product expansion
- Templates library (invoice, quotation, letters), public pages (Features, About, Contact).
- Email/WhatsApp sending providers for invoices and reminders (with consent).
- GST e-invoice (IRN) / e-way bill integrations via a GSP; GSTR-1 JSON.
- Multi-warehouse stock (`do_warehouses`), partial credit notes, purchase returns.
- Sheet style fidelity / editor licence decision; Writer server-side PDF.
- Mobile layout polish; PWA/offline.

## Decisions needed from you
1. Approve **P0** as the next implementation step (my recommendation).
2. Payment gateway: Razorpay or Cashfree? (P2)
3. Should STAFF see financial reports (cost prices, payables)? Today: yes.
4. Should manual stock OUT be allowed to go negative? Today: yes.
5. Production hosting: stay on the internal RHEL server for the pilot, or move to DigitalOcean now?
