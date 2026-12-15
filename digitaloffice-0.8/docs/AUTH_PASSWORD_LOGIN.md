# User ID + password sign-in, sign-up and email verification (0.7.0-auth)

Status (14 Dec 2026): **built and deployed on the dev server; smoke test 158 passed, 0 failed** (user's server output:
128 existing checks + 30 new auth checks). Browser checks (sign-in page, sign-up + verify banner + dev link,
staff temporary password + forced change, My account): **OK** (user, 14 Dec 2026). Production parts (SMTP email,
Google verification) not tested - dev has no SMTP / closed port 587 by design.
Branch suggestion: `auth-password`.
DB migration: **V9__password_login.sql** (additive). The customer ledger moves to V10.

## What users get
| Who | What |
|---|---|
| New business owner | **Create account** (/register): name, email (= user ID), password. Works immediately; a banner asks to verify the email. |
| Anyone | **Sign in** with user ID / email + password. Google sign-in button appears automatically when GOOGLE_CLIENT_ID is set (production). |
| Unverified user | Verify by **email link** (production, needs SMTP) or **Verify with Google** (My account). Until verified: can work, but team invites are not accepted. |
| Owner / admin | Team page: **Create a sign-in** for staff (user ID + 12-character temporary password shown once). **Reset password** for those staff accounts. |
| Staff with temporary password | Must choose a new password at first sign-in (the API refuses everything else until then). |
| Forgot password | /forgot-password sends a 1-hour link (production with SMTP). Staff accounts: owner resets on Team page. Owner without email: `./scripts/reset-password.sh <user ID>` on the server. |
| Everyone | **My account**: sign-in methods, verification status, change password (signs out other devices), add password to a Google-only account, link Google. |

## Security
- BCrypt (cost 12); passwords never stored or logged. Policy: 10-128 characters, not common, must not contain the user ID.
- Same error for unknown user and wrong password ("Invalid user ID or password"), same timing.
- 5 wrong passwords -> locked 15 minutes (429). Plus the existing NGINX limit on /api/auth/ (20/min per IP).
- Password change / reset / owner reset increases `token_version`: all older sessions end. Inactive users are rejected on every request.
- Email links: 256-bit random, only SHA-256 stored, one-time, 24 h (verify) / 1 h (reset), max 3 per hour. Forgot-password always answers 204.
- Team invites accepted only for proven emails (verification link, Google, or reset link opened from that inbox).
- Pre-hijack protection: if the real owner signs in with Google for an address someone registered but never verified, the Google user keeps the account and the unproven password is switched off.
- Owner can reset only accounts **their business created** (`do_users.managed_by_business_id`), never a self-managed account.
- Every sign-in, failure, lock, verification, password change and reset is written to `do_audit_logs`.

## Dev server (no SMTP, port 587 closed) - how emails work
With `SMTP_HOST` empty and `APP_ENV=dev`, emails are **not sent**: the full email (with the link) is written to the backend log
and kept in a dev-only outbox (`GET /api/auth/dev/outbox?to=<email>`, 404 outside dev). The smoke test reads links from there.
```bash
docker compose logs backend | grep -A8 "DEV EMAIL"
```
The links in dev emails are relative (`/verify-email?token=...`): open `http://localhost:3009` + that path through the SSH tunnel.

Demo user (dev only) can also sign in with **demo@digitaloffice.work / DigitalOffice#2026**.

## Production settings (.env) - when you move to prod
```
APP_PUBLIC_URL=https://your-host          # used in email links
SMTP_HOST=smtp.gmail.com                  # or your provider / relay
SMTP_PORT=587
SMTP_USERNAME=you@yourdomain
SMTP_PASSWORD=<app password>              # Gmail: Google account -> Security -> App passwords
MAIL_FROM="DigitalOffice <you@yourdomain>"
GOOGLE_CLIENT_ID=<web client id>          # for Google sign-in / Verify with Google
```

## Files
Created (backend): `db/migration/V9__password_login.sql`, `auth/AccountService.java`, `auth/PasswordPolicy.java`, `auth/Secrets.java`,
`auth/EmailTokenService.java`, `auth/MailService.java`, `auth/PasswordResetCommand.java`, `business/TeamAccountService.java`,
test `auth/PasswordPolicyTest.java`.
Modified (backend): `pom.xml` (spring-boot-starter-mail), `application.yml`, `auth/AuthController.java`, `user/User.java`,
`user/AuthIdentity.java`, `user/AuthIdentityRepository.java`, `user/UserRepository.java`, `user/UserDto.java`, `user/UserService.java`,
`security/JwtService.java`, `security/JwtAuthFilter.java`, `security/SecurityConfig.java`, `business/TeamService.java`,
`business/TeamController.java`, `demo/DemoDataSeeder.java`, `config/ProductionSafetyCheck.java`.
Created (frontend): `pages/Register.tsx`, `pages/AuthPages.tsx` (verify, forgot, reset, forced change), `pages/app/Account.tsx`,
`components/PasswordField.tsx`, `components/VerifyEmailBanner.tsx`.
Modified (frontend): `pages/Login.tsx`, `lib/auth.tsx`, `lib/types.ts`, `components/RequireAuth.tsx`, `components/AppLayout.tsx`,
`pages/app/Team.tsx`, `App.tsx`.
Other: `docker-compose.yml`, `.env.example`, `scripts/reset-password.sh` (new), `scripts/smoke_test.py` (+~35 auth checks).

## Database (V9)
`do_auth_identities` + password_hash, failed_attempts, locked_until, must_change_password, password_changed_at;
`do_users` + token_version, email_verified_at, managed_by_business_id; new table `do_email_tokens`;
existing Google users get `email_verified_at`. Nothing is dropped or deleted.
Rollback: restore the backup taken by upgrade.sh. (Old code also runs on V9 - all new columns have defaults - but
password accounts would not be able to sign in.)

## Deploy + test (dev server)
```bash
cd ~/digitaloffice-0.6
git checkout main && git checkout -b auth-password
# copy the files listed above, then:
chmod +x scripts/*.sh
./scripts/upgrade.sh                                   # backup -> build (unit tests incl. PasswordPolicyTest) -> start
docker compose logs backend | grep -E "Migrating|Successfully applied|Email:|Demo user"
python3 scripts/smoke_test.py --base-url http://127.0.0.1:8181 --report docs/TEST_REPORT_auth.md
```
Expected: `Migrating schema "public" to version "9 - password login"`, `Email: SMTP not configured ... (dev only)`, smoke test all PASS.

## Browser checklist (tunnel, Ctrl+F5)
1. /login shows User ID + Password, "Forgot password?", "Create an account", and (dev) Demo button.
2. Create an account -> lands on Business Profile setup; amber banner "Please verify ...".
3. Banner "Resend email" -> toast; `docker compose logs backend | grep -A8 "DEV EMAIL"` shows the link; open it via the tunnel -> "verified", banner gone.
4. Sign out, sign in with email + password. Wrong password 5x -> "Too many wrong passwords".
5. Team -> Create a sign-in (e.g. ravi.k, Staff) -> dialog with user ID + temporary password (Copy works).
6. Private window: sign in as ravi.k with the temporary password -> "Choose your own password" page -> after saving, the app opens.
7. Team -> Reset password for ravi.k -> new temporary password; ravi.k's open session is signed out.
8. My account: verified badge, change password (other sessions signed out).
9. Forgot password page -> same message for any email; dev log shows the reset link for a real account.
