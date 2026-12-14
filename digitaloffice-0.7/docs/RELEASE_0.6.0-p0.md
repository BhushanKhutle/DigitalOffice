# Release 0.6.0-p0 - Security & Stability (P0)

Branch: `p0-security-stability` · Base: 0.5.0 · DB migration: **V8** (additive)

> **Test status (updated 11 Dec 2026):** the user built and started 0.6.0-p0 on the RHEL server (dev mode); V1-V8 applied on a fresh database; smoke test first run **127 passed, 1 failed** (test-script baseline bug, fixed in `scripts/smoke_test.py`); re-run **128 passed, 0 failed** (user's server output, 11 Dec 2026). Browser checks (partial credit note, badges/Outstanding, owner stock override, Team toggle): **all 4 passed**. Ports 5432/8181/3009 on 127.0.0.1: **verified**. Barcode scan-bar fix (`BarcodeScanBar.tsx`): **verified**. **P0 COMPLETE FOR DEV.** N/A: V8 backfill on 0.5 data (old DB removed). Deferred to production, not tested: step 11 (prod refusal), HTTPS, Google sign-in.
>
> Original note: **when this release was written, nothing had been compiled, built, deployed or tested.** The code was written in an environment that cannot run git, Maven, npm, Docker or Python. Every check below is a command for you to run. Please paste the outputs back; only then can any item be marked verified.

## What changes for users
1. **No demo login in production.** Sign-in = Google only (needs `GOOGLE_CLIENT_ID`, HTTPS and a hostname). Demo login exists only on a dev instance (`APP_ENV=dev`).
2. **Credit notes:** a dialog to credit part of an invoice (quantity per line), with reason and optional "goods returned to stock". Double clicks / retries can't create a second note. Invoices show *Partly / Fully credited*; outstanding = total - paid - credited, also in receivables, reminders and dashboard.
3. **Staff** don't see Reports, Purchases, profit, cost prices or supplier balances unless the owner enables it (Team -> "Staff access to financials"). Enforced by the backend.
4. **Stock can't go below zero** by any movement. The owner can override with a reason (shown in stock history and the audit log).
5. **Dates** ("today", overdue days, attendance, financial year) follow India time even though containers run in UTC.
6. Errors show a short message plus a reference id; details are only in the server log.

## Files

Created:
```
backend/src/main/java/work/digitaloffice/config/ProductionSafetyCheck.java
backend/src/main/java/work/digitaloffice/common/RequestIdFilter.java
backend/src/main/java/work/digitaloffice/common/BusinessDates.java
backend/src/main/java/work/digitaloffice/invoice/CreditNoteCalculator.java
backend/src/main/resources/db/migration/V8__p0_credit_notes_permissions_stock.sql
backend/src/test/java/work/digitaloffice/invoice/CreditNoteCalculatorTest.java
backend/src/test/java/work/digitaloffice/config/ProductionSafetyCheckTest.java
backend/src/test/java/work/digitaloffice/common/BusinessDatesTest.java
frontend/src/components/CreditNoteDialog.tsx
frontend/nginx-tls.conf
docker-compose.tls.yml
scripts/make-selfsigned-cert.sh
scripts/upgrade.sh
docs/p0/P0_PLAN.md
docs/RELEASE_0.6.0-p0.md
```

Modified:
```
backend/Dockerfile
backend/src/main/resources/application.yml
backend/src/main/java/work/digitaloffice/DigitalOfficeApplication.java
backend/src/main/java/work/digitaloffice/config/AppProperties.java
backend/src/main/java/work/digitaloffice/security/JwtService.java
backend/src/main/java/work/digitaloffice/demo/DemoDataSeeder.java
backend/src/main/java/work/digitaloffice/auth/AuthController.java
backend/src/main/java/work/digitaloffice/business/Business.java
backend/src/main/java/work/digitaloffice/business/BusinessAccessService.java
backend/src/main/java/work/digitaloffice/business/TeamService.java
backend/src/main/java/work/digitaloffice/business/TeamController.java
backend/src/main/java/work/digitaloffice/common/GlobalExceptionHandler.java
backend/src/main/java/work/digitaloffice/invoice/Invoice.java
backend/src/main/java/work/digitaloffice/invoice/InvoiceItem.java
backend/src/main/java/work/digitaloffice/invoice/InvoiceDtos.java
backend/src/main/java/work/digitaloffice/invoice/InvoiceService.java
backend/src/main/java/work/digitaloffice/invoice/InvoiceRepository.java
backend/src/main/java/work/digitaloffice/invoice/InvoiceController.java
backend/src/main/java/work/digitaloffice/report/ReportController.java
backend/src/main/java/work/digitaloffice/finance/FinanceController.java
backend/src/main/java/work/digitaloffice/purchase/PurchaseController.java
backend/src/main/java/work/digitaloffice/purchase/PurchaseService.java
backend/src/main/java/work/digitaloffice/inventory/StockService.java
backend/src/main/java/work/digitaloffice/inventory/StockMovement.java
backend/src/main/java/work/digitaloffice/inventory/InventoryController.java
backend/src/main/java/work/digitaloffice/hr/HrService.java
backend/src/main/java/work/digitaloffice/quotation/QuotationService.java
frontend/Dockerfile
frontend/package.json
frontend/src/lib/types.ts
frontend/src/lib/business.tsx
frontend/src/components/AppLayout.tsx
frontend/src/pages/app/Dashboard.tsx
frontend/src/pages/app/Invoices.tsx
frontend/src/pages/app/InvoiceView.tsx
frontend/src/pages/app/Products.tsx
frontend/src/pages/app/Suppliers.tsx
frontend/src/pages/app/PurchaseView.tsx
frontend/src/pages/app/Finance.tsx
frontend/src/pages/app/Team.tsx
docker-compose.yml
.env.example
.gitignore
scripts/smoke_test.py
docs/assessment/*.md (8 reports: P0 status block at the top of each)
```

No feature was removed. Existing API calls stay compatible (e.g. `POST /invoices/{id}/credit-note` without a body still credits everything remaining).

## Database changes (V8, additive only)
See `docs/assessment/DATABASE_AUDIT.md` (top) or the SQL file. New columns have defaults; no column is dropped or retyped; no rows are deleted. Existing credit notes are linked to their invoices and those invoices get `credited_total` / `credit_status`. Invoices that 0.5.0 credited more than once get an `OVER_CREDITED_REVIEW` audit-log row for you to check.

---

## Upgrade on the RHEL server - exact commands

Replace `~/digitaloffice-new` with your real folder. Run as the user that runs Docker.

### Step 0 - Look before touching anything
```bash
cd ~/digitaloffice-new
docker compose ps
docker volume ls | grep -i pgdata          # expect: digitaloffice-new_pgdata
grep -E '^(DEV_LOGIN_ENABLED|POSTGRES_USER|POSTGRES_DB|FRONTEND_HOST_PORT|BACKEND_HOST_PORT|POSTGRES_HOST_PORT|CORS_ALLOWED_ORIGINS)=' .env
```

### Step 1 - Backup BEFORE changing code (old stack still running)
```bash
mkdir -p backups && chmod 700 backups
docker compose exec -T postgres pg_dump -U digitaloffice -d digitaloffice -Fc > backups/pre-p0_$(date +%F_%H%M).dump
docker compose exec -T postgres pg_restore --list < backups/pre-p0_*.dump | head -5    # must list contents, no error
ls -lh backups/
cp .env .env.bak-pre-p0
```
(Use your real `POSTGRES_USER` / `POSTGRES_DB` if they differ.)

### Step 2 - Git branch
```bash
git status
# Only if it says "not a git repository":
#   git init && git add -A && git commit -m "DigitalOffice 0.5.0 baseline (as deployed)"
git checkout -b p0-security-stability
```

### Step 3 - Copy the new code in (keeps .env, backups, certs)
Upload the delivered `digitaloffice` folder to e.g. `/tmp/digitaloffice-p0`, then:
```bash
rsync -av --exclude .env --exclude 'backups/' --exclude 'certs/' --exclude 'node_modules/' /tmp/digitaloffice-p0/ ./
chmod +x scripts/*.sh
git add -A && git commit -m "P0: security & stability (0.6.0-p0)"
git diff HEAD~1 --stat
```
If you had edited `frontend/nginx.conf` on the server by hand, check `git diff HEAD~1 -- frontend/nginx.conf` now.

### Step 4 - Strong database password (needed for production mode)
The existing volume keeps its OLD password even if `.env` changes, so change it inside Postgres first:
```bash
NEWPW=$(openssl rand -base64 30 | tr -d '/+=' | cut -c1-28); echo "$NEWPW"
docker compose exec -T postgres psql -U digitaloffice -d digitaloffice -c "ALTER USER digitaloffice WITH PASSWORD '$NEWPW';"
```
Put the same value into `.env` as `POSTGRES_PASSWORD` in step 6.

### Step 5 - Frontend lockfile (one time, no Node needed on the host)
```bash
docker run --rm -v "$PWD/frontend":/app -w /app node:22-alpine npm install --package-lock-only --no-audit --no-fund
ls -l frontend/package-lock.json
git add frontend/package-lock.json && git commit -m "Add frontend lockfile"
```

### Step 6 - .env
Edit `.env` (keep your other values):
```bash
# --- P0 test phase: DEV stack reachable only from the server itself ---
APP_ENV=dev
DEV_LOGIN_ENABLED=true
COMPOSE_PROJECT_NAME=digitaloffice-new        # same name as before -> same containers, network and volume
PGDATA_VOLUME=digitaloffice-new_pgdata        # the volume from step 0
FRONTEND_HOST_PORT=127.0.0.1:3009             # NOT reachable from the network while dev login is on
BACKEND_HOST_PORT=8181
POSTGRES_HOST_PORT=5432
POSTGRES_PASSWORD=<value from step 4>
JWT_SECRET=<output of: openssl rand -base64 48>
CORS_ALLOWED_ORIGINS=http://localhost:3009
```
Open the UI from your PC through an SSH tunnel: `ssh -L 3009:127.0.0.1:3009 root@10.131.162.134`, then http://localhost:3009.

### Step 7 - Optional: unit tests on their own (they also run inside the image build)
```bash
docker run --rm -v "$PWD/backend":/app -w /app maven:3.9-eclipse-temurin-21 mvn -B test
# expect at the end: Tests run: N, Failures: 0, Errors: 0 ... BUILD SUCCESS
docker run --rm -v "$PWD/frontend":/app -w /app node:22-alpine sh -c "npm ci --no-audit --no-fund && npm run typecheck"
# expect: no output from tsc and exit code 0 (check with: echo $?)
```
(The second command creates `frontend/node_modules` owned by root; it's in `.gitignore` and `.dockerignore`. Delete it afterwards with `rm -rf frontend/node_modules` if you like.)

### Step 8 - Upgrade (backup -> build -> start -> health)
```bash
./scripts/upgrade.sh
```
The build stops if a backend unit test fails or the frontend has a type error. If the type check reports errors, paste them to me; don't use `build:nocheck` for the pilot.

### Step 9 - Verify migration and configuration
```bash
docker compose exec -T postgres psql -U digitaloffice -d digitaloffice -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 3;"
docker compose exec -T postgres psql -U digitaloffice -d digitaloffice -c "SELECT credit_status, count(*) FROM do_invoices WHERE invoice_type='TAX_INVOICE' GROUP BY 1;"
docker compose exec -T postgres psql -U digitaloffice -d digitaloffice -c "SELECT entity_id, details FROM do_audit_logs WHERE action='OVER_CREDITED_REVIEW';"
ss -ltnp | grep -E ':(5432|8181|3009)\b'           # all three should show 127.0.0.1 in this dev phase
docker inspect -f '{{json .HostConfig.LogConfig}}' $(docker compose ps -q backend)   # max-size 10m, max-file 5
docker compose ps                                   # backend and frontend "healthy"
```

### Step 10 - Smoke test (dev stack)
```bash
python3 scripts/smoke_test.py --base-url http://127.0.0.1:8181 --report docs/TEST_REPORT_0.6.0-p0.md
```
New checks: partial credit notes, duplicate submit, over-credit, cancel blocked after credit, credit-adjusted payments and reminders, negative stock + owner override, staff 403 on reports/finance/purchases, hidden cost prices and supplier balances, owner toggle on/off, staff override refused.

### Step 11 - Prove production mode refuses unsafe settings
```bash
APP_ENV=prod DEV_LOGIN_ENABLED=true docker compose up -d backend
sleep 20; docker compose logs --tail=30 backend | grep -A8 "Refusing to start"     # expect the list of problems
docker compose up -d backend                                                         # back to the .env values
```

---

## Pilot (production mode, HTTPS) - when hostname + Google client exist
1. DNS name (e.g. `pilot.digitaloffice.work`) pointing to 10.131.162.134; trusted certificate as `certs/fullchain.pem` + `certs/privkey.pem` (for a quick test only: `./scripts/make-selfsigned-cert.sh pilot.digitaloffice.work 10.131.162.134` - browsers warn, Google sign-in won't accept it).
2. Google Cloud console: OAuth client (Web), authorised JavaScript origin `https://pilot.digitaloffice.work`.
3. `.env`: `APP_ENV=prod`, `DEV_LOGIN_ENABLED=false`, `GOOGLE_CLIENT_ID=...`, `CORS_ALLOWED_ORIGINS=https://pilot.digitaloffice.work`. `FRONTEND_HOST_PORT` is ignored with the TLS overlay, which publishes `FRONTEND_HTTP_PORT` (80) and `FRONTEND_HTTPS_PORT` (443); open them in firewalld (`firewall-cmd --add-service=http --add-service=https --permanent && firewall-cmd --reload`).
4. `./scripts/upgrade.sh --tls`
5. `python3 scripts/smoke_test.py --base-url https://pilot.digitaloffice.work --expect-prod` (expects dev login refused and 401 without a token).

## Rollback
```bash
docker compose down                       # never add -v
git checkout <previous branch, e.g. main or master>
cp .env.bak-pre-p0 .env                   # note: if you ran step 4, set POSTGRES_PASSWORD to the NEW password
docker compose up -d --build
./scripts/restore.sh backups/pre-p0_<stamp>.dump      # asks before overwriting
```
Because V8 is additive, 0.5.0 also starts on the V8 schema without a restore; restore anyway if credit notes were created with 0.6.0.

## Regressions to watch
- First type-checked frontend build may fail on old hidden type errors (by design; send me the output).
- Staff users lose Reports/Purchases until the owner enables them (by design).
- Manual stock OUT below zero and purchase cancel after goods were sold now return 409 (owner override available).
- Backend refuses to start in prod mode with weak settings; this is intended.
- `docker compose` now requires `POSTGRES_PASSWORD` and `JWT_SECRET` in `.env`.
- Plain-HTTP access on 10.131.162.134:3009 is gone in the dev phase (tunnel) and replaced by HTTPS in the pilot.
