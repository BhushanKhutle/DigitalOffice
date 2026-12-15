# DigitalOffice.work - handoff / where we stopped

Last updated: **14 Dec 2026**. Keep this file in the code folder; update the "Current step" section after every step.

## How to resume in a new chat
1. Make sure this code folder (with this `docs/HANDOFF.md`) is in the Claude project folders.
2. Start the chat with the prompt at the bottom of this file.

## Environment
- Server: RHEL 9 `root@sidcpprpsjwl01` (10.131.162.134), folder `~/digitaloffice-0.6`, Docker Compose.
- Ports (all bound to 127.0.0.1): backend 8181, frontend 3009, postgres 5432. UI via SSH tunnel:
  `ssh -L 3009:127.0.0.1:3009 root@10.131.162.134` -> http://localhost:3009
- Mode: **DEV only** (`APP_ENV=dev`, demo login). Production (HTTPS, Google client, SMTP, new secrets) is deferred until the user says so.
- Demo sign-in: "Continue as Demo User", or `demo@digitaloffice.work` / `DigitalOffice#2026` (dev only).
- Dev has no SMTP (port 587 closed): verification / reset emails are written to `docker compose logs backend | grep -A8 "DEV EMAIL"`.
- Deploy pattern: copy changed files -> `./scripts/upgrade.sh` (backup -> build with unit tests + type check -> start -> health)
  -> `python3 scripts/smoke_test.py --base-url http://127.0.0.1:8181` -> browser checklist -> git commit / merge / tag.
- The database on dev is the only copy: nightly `scripts/backup.sh` cron + off-server copy is still **the user's open action**.

## Working rules (agreed)
- Inspect first, explain root cause / plan, wait for approval before multi-file, DB or API changes.
- Smallest change; never remove working features; additive Flyway migrations only; backup before migrations.
- Report every modified file, commands and test results. **Never claim a test passed unless the user ran it.**
- Three task templates: bug fix (trace -> propose -> approval -> fix), new module (reuse, full stack, tests), UI/UX (polish within the design system).

## Done and verified on dev
| Step | Result |
|---|---|
| P0 security & stability (V8) | smoke 128/128, browser OK |
| Barcode scan bar fix | OK |
| UI/UX U1-U4 (design system, mobile drawer, pages, mobile line cards) | deployed, OK |
| Auth: user ID + password, sign-up, email verification, staff accounts (V9) | smoke 158/158, browser OK |
| Customer ledger / statement (V10) | deployed ("done"); **smoke total not yet reported (expected 167)** |

Migrations so far: V1-V11 applied on dev (V11 user-confirmed deployed). P1.2 introduced no migration.

## Current step (resume here)
**P1.3 - Audit Log Viewer (owner-only)**: patch prepared; awaiting build, smoke and browser verification. Reuses existing `do_audit_logs` and `AuditService`; no migration is planned.

**P1.2 patch applied**; review diff, build, test and verify before deployment.

**P1.1 - Reverse a wrongly recorded payment (V11)**: deployed (user-confirmed; verification evidence not reviewed here).
Details, file list, deploy commands and browser checklist: `docs/P1_1_PAYMENT_REVERSAL.md`.
Next actions:
1. User copies the P1.1 files, runs `./scripts/upgrade.sh` on branch `p1-1-payment-reversal`.
2. Check `docker compose logs backend | grep -E "Migrating|Successfully applied"` -> version 11.
3. Smoke test: expected **182 passed** (167 + 15). Send any FAIL lines.
4. Browser checklist (5 points in the doc).

## Next (P1 plan, approved order)
| # | Item | Status |
|---|---|---|
| P1.1 | Reverse wrong payments (invoice / supplier / salary) - V11 | deployed (user-confirmed; verification evidence pending) |
| P1.2 | Real profit report (invoices - credit notes - purchases - expenses) | patch applied; awaiting build/test/deploy verification |
| P1.6 | Deactivate products / customers | later |
| P1.3 | Audit log viewer (owner) | patch prepared; awaiting build / test / browser verification |
| P1.4 | Server-side paging / search for lists | later |
| P1.5 | One shared line-item editor (invoice uses LineItemsEditor) | later |
| P1.7 | Integration tests (Testcontainers) + tenant-isolation test; CI | later - open question: GitHub/GitLab repo, or tests in the Docker build only? |

Deferred (user decision): production move (HTTPS/TLS overlay, GOOGLE_CLIENT_ID + hostname, SMTP settings, new JWT/DB secrets,
prod-refusal test), Razorpay / subscriptions (P2).

## Key docs
`docs/RELEASE_0.6.0-p0.md`, `docs/assessment/*.md` (8 reports), `docs/UI_U1_U2.md`, `docs/UI_U3.md`, `docs/UI_U4.md`,
`docs/AUTH_PASSWORD_LOGIN.md`, `docs/CUSTOMER_LEDGER.md`, `docs/P1_1_PAYMENT_REVERSAL.md`, this file.

## Prompt to start the next chat
```
Continue DigitalOffice.work. Read docs/HANDOFF.md in the project code folder first, then the doc for the
current step. P1.1 is user-confirmed deployed and P1.2 is user-confirmed complete (180 passed, 0 failed). Current step is P1.3 (owner-only Audit Log Viewer).
Here are my results: <paste upgrade.sh / Flyway lines / smoke test summary, or "not deployed yet">.
Follow the agreed rules (inspect first, approval before changes, never claim untested passes).
```
