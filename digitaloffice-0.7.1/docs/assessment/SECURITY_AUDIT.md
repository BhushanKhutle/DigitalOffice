# Security Audit - DigitalOffice 0.5.0

> **P0 VERIFIED ON DEV - 11 Dec 2026** (RHEL server, `APP_ENV=dev`): image build incl. backend unit tests + frontend type check OK; V1-V8 on a fresh DB OK; smoke test 128/128 PASS; ports 5432/8181/3009 bound to 127.0.0.1; browser checks (partial credit note, credit badges + Outstanding column, owner stock override prompt, Team toggle) OK. In the table below, "Code done, not tested" now means **verified on dev**, except S5 (HTTPS) and the production-refusal behaviour, which are **deferred to production** and not yet tested. Google sign-in: not tested.
>
> **P0 update - 0.6.0-p0 (11 Dec 2026).** Status key: **Code done, not tested** = written in the delivered tree but NOT compiled, built or run by anyone yet. Change to "Verified" only after you run the commands in `docs/RELEASE_0.6.0-p0.md` and paste the results.
>
> | # | P0 status | What changed |
> |---|---|---|
> | S1 | Code done, not tested | `DEV_LOGIN_ENABLED` defaults to false (yml + compose). Dev login works only if `APP_ENV=dev` AND enabled (`AppProperties.devLoginActive`). Production refuses to start with it on (`ProductionSafetyCheck`). Demo seeder only in dev. |
> | S2 | Code done, not tested | Pending invites are accepted only on Google sign-in (or dev login on a dev instance). "Add existing user" only matches users with a Google identity. (`TeamService.acceptPendingInvites`, `invite`) |
> | S3 | Code done, not tested | No JWT default. Production refuses a missing, sample, `change-me`, <48-byte or low-variety secret. Unit tests: `ProductionSafetyCheckTest`. |
> | S4 | Code done, not tested | Postgres and backend published on `127.0.0.1` only. `POSTGRES_PASSWORD`/`JWT_SECRET` required by compose; prod refuses default/short DB passwords. **The existing volume keeps its old password until you run `ALTER USER` (release notes step 4).** |
> | S5 | Code done, not tested | `docker-compose.tls.yml` + `frontend/nginx-tls.conf` (HTTP->HTTPS redirect, TLS 1.2/1.3, HSTS). Production refuses non-`https://` CORS origins, so a prod instance cannot be configured for plain HTTP. Needs a certificate; Google sign-in needs a hostname (not an IP). |
> | S6 | Open (P2) | Not in P0 scope. |
> | S7 | Code done, not tested | Catch-all handler returns a generic 500 with a `requestId`; details only in the server log. `include-message: never`. Request id in every log line (`RequestIdFilter`). |
> | New | Code done, not tested | Financial data (reports, profit, purchases, supplier balances, cost prices) restricted to OWNER/ADMIN in the **backend** (`BusinessAccessService.requireFinancials`); owner can allow staff (Team page). |
> | S8-S16 | Unchanged | |

Static review of code and repository defaults. No penetration test was performed. Where findings concern the live server, they assume the server uses the repository defaults; please confirm against your real `.env`.

## Release blockers (must fix before any real customer data)

| # | Severity | Finding | Why it matters | Fix |
|---|---|---|---|---|
| S1 | **Critical** | `DEV_LOGIN_ENABLED` defaults to **true** (compose + yml). The demo login lets anyone sign in as **any email** without a password. | Account takeover. Combined with invites (S2) it grants membership of real businesses. | Default to `false`; refuse to start with dev login on unless an explicit `APP_ENV=dev` |
| S2 | **Critical** | Pending invites are accepted for whoever signs in with that email. With dev login on, an attacker signs in as the invited address and joins the business with the invited role. Team invites also match existing users by email, including DEV-created users. | Privilege escalation into other businesses | S1 fixes the dev path. Also only accept invites for Google-verified identities |
| S3 | **Critical** | Default **JWT secret** `change-me-dev-secret…` is used when `JWT_SECRET` is unset (compose and yml fallback). | Anyone can mint tokens for any user id | No default; fail startup if unset, short or equal to the sample |
| S4 | **High** | **Postgres 5432** and **backend 8181** are published on `0.0.0.0`. The backend port bypasses NGINX rate limits; Postgres uses default credentials. | Direct DB access / brute force; API without rate limits | Remove the `ports:` for postgres and backend (or bind `127.0.0.1:`); expose only NGINX |
| S5 | **High** | Site runs on **plain HTTP**. JWTs and business data travel in clear text on the network. | Token theft on the LAN/internet | HTTPS (Cloudflare or Let's Encrypt), HSTS |
| S6 | **High** | **JWT in localStorage + no CSP** on the SPA. 12-hour tokens, no revocation, no server-side logout. | Any XSS = full account access for 12 h | Add a strict CSP in NGINX; shorter token plus refresh, or an httpOnly cookie + CSRF token |

## Other findings

| # | Severity | Finding | Fix |
|---|---|---|---|
| S7 | Medium | `server.error.include-message: always` and no catch-all handler, so internal exception messages (possibly SQL) reach clients. | Generic 500 handler that logs details server-side and returns a reference id |
| S8 | Medium | Rate limiting only in NGINX, keyed on `$binary_remote_addr`. Behind Cloudflare every client shares Cloudflare IPs (one bucket), so real IPs need `real_ip_header CF-Connecting-IP` + `set_real_ip_from`. | Configure when Cloudflare is added; consider app-level limits on auth and import endpoints |
| S9 | Medium | No account deletion, data export, privacy policy or terms (spec 9.2, 13; India DPDP Act). | P2 |
| S10 | Medium | Uploaded files: PDF magic-byte check, JSON check, size and quota limits. No malware scanning (spec 13). Files are only rendered in the browser (pdf.js), never executed server-side. | ClamAV sidecar when cloud storage opens to the public |
| S11 | Medium | Payment webhooks not implemented yet, so there's no risk today. When added, verify the signature and make processing idempotent; never trust the frontend. | P2 design |
| S12 | Medium | Audit log exists but can't be viewed; no alerting on suspicious activity (many failed logins, mass deletes). | Audit viewer + log monitoring (P3) |
| S13 | Low | Logo upload: data URL checked for PNG/JPEG/WebP prefix and size; **SVG rejected**. The image bytes are not decoded server-side, so a non-image with an image prefix is accepted but only ever rendered as `<img>`. | Acceptable; optionally decode with ImageIO |
| S14 | Low | Frontend NGINX container runs as root (default image); no `read_only`, no `no-new-privileges`, no resource limits. Backend runs as non-root (good). | Harden compose (P3) |
| S15 | Low | Removing a member takes effect immediately (membership checked per request), but their JWT stays valid for other businesses until it expires. This is expected. | Covered by S6 |
| S16 | Info | CORS restricted to configured origins; CSRF not applicable to the bearer-token API; SQL fully parameterised; business isolation on every endpoint; roles enforced server-side. | Keep |

## Secrets inventory
| Secret | Where | Status |
|---|---|---|
| `JWT_SECRET` | `.env` → backend | Has an insecure default (S3) |
| `POSTGRES_PASSWORD` | `.env` → postgres, backend | Insecure default (D1/S4) |
| `GOOGLE_CLIENT_ID` | `.env` → backend → `/api/auth/config` (public by design) | Not set yet |
| Payment keys | not yet | P2: keep server-side only |

`.env` is in `.gitignore` (good). Nothing secret is bundled into the frontend: `VITE_API_BASE_URL` is the only build-time variable.

## Recommended production `.env` checks (one-time)
```bash
grep -E '^(DEV_LOGIN_ENABLED|JWT_SECRET|POSTGRES_PASSWORD)=' .env
# expect: DEV_LOGIN_ENABLED=false, JWT_SECRET=<64+ random chars>, POSTGRES_PASSWORD=<strong>
openssl rand -base64 48   # generate a JWT secret
```
