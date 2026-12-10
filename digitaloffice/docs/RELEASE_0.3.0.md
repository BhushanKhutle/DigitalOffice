# Release 0.3.0 - Team & roles, payment reminders, PDF annotations, backups

Builds on 0.2.0 (verified 47/47 API checks on 10 Dec 2026). All changes are additive.

## 1. Team members and roles (spec 9.3, 13 "role-based access control")
- **Team page** (Account → Team): list members, invite by email, change role (owner only), remove member, revoke pending invites.
- Invites for emails without an account are stored and **accepted automatically** when that person signs in with the same email (Google-verified email in production; dev login in development).
- Rules: a business always keeps at least one owner; you cannot change or remove yourself; only an owner can add or remove an owner.
- **Server-enforced permissions** (403 for STAFF):

| Action | OWNER | ADMIN | STAFF |
|---|---|---|---|
| Invoices, quotations, purchases, stock, customers, suppliers, cash-book entries, attendance | ✅ | ✅ | ✅ |
| Cancel invoice / credit note / cancel purchase | ✅ | ✅ | ❌ |
| Delete sale or expense entry | ✅ | ✅ | ❌ |
| Salaries (view, generate, pay); create/edit employees | ✅ | ✅ | ❌ (employee list visible without salary, for attendance) |
| Edit business profile, invite/remove members | ✅ | ✅ | ❌ |
| Change roles, remove an owner | ✅ | ❌ | ❌ |

- The UI hides what a role can't use (sidebar shows "Your role", Salary/Employees hidden for staff, cancel/delete buttons hidden). The server enforces the same rules regardless of the UI.

## 2. Payment reminders (Sales → Payment Reminders)
- All unpaid invoices with days overdue (from the due date, or the invoice date if there is no due date), outstanding amount and customer contact details.
- **WhatsApp** (opens `wa.me` with the message pre-filled; 10-digit numbers get +91), **Email** (opens your mail app), **Copy**.
- Editable message template with `{customer} {invoice} {date} {amount} {due} {business}`, saved in the browser. Excel export of the outstanding list.
- Nothing is sent automatically. Automated WhatsApp/SMS would need a provider (e.g. WhatsApp Business API) and customer consent.

## 3. PDF basic annotations (spec 3.3, the last missing MVP item)
- Tools in the PDF toolbar: **Highlight** (drag), **Box** (drag, red outline), **Text** (click, choose size), **Eraser** (click an annotation), **Undo** per page.
- Annotations are stored in PDF coordinates, so they stay in place across zoom, page rotation, reorder, merge and split.
- On **Download PDF** they are drawn into the page content (flattened), so every PDF reader shows them.
- Limitation: added text uses the standard Helvetica font, which covers Latin characters only. Characters such as ₹ or Hindi text are replaced with `?`. Embedding a Unicode font is a possible follow-up.

## 4. Backups (spec 7.1, 8.4)
- `scripts/backup.sh` writes a compressed `pg_dump` (custom format), **verifies it is readable**, and deletes backups older than 14 days (`RETENTION_DAYS`).
- `scripts/restore.sh <file> --test` restores into a scratch database, prints row counts and drops it (a restore drill).
- `scripts/restore.sh <file>` restores into the live database: it asks for confirmation, takes a safety backup first and stops and starts the backend.
- Cron line and off-server copy advice are in the script header.

## 5. Other changes
- Removed the duplicate `commons-logging` jar, which removes the startup warning.
- Backend version 0.3.0.
- `smoke_test.py` adds 12 checks for reminders, team and roles (59 checks in total).

## Database / API
- `V4__team_invites.sql`: `do_business_invites` table, plus indexes on lower(email).
- New endpoints under `/api/businesses/{id}`:
  - `GET /members`, `GET /members/me`, `POST /members/invite {email, role}`, `PUT /members/{memberId} {role}`, `DELETE /members/{memberId}`, `DELETE /members/invites/{inviteId}`
  - `GET /reports/unpaid-invoices`
- Changed (now OWNER/ADMIN only): invoice cancel and credit note, purchase cancel, sale/expense delete, all `/salaries*`, employee create/update.

## Upgrade
```bash
./scripts/backup.sh                      # back up first (chmod +x scripts/*.sh once)
docker compose up -d --build             # Flyway applies V4
python scripts/smoke_test.py --base-url http://localhost:8181 --report docs/TEST_REPORT.md
./scripts/restore.sh backups/<latest>.dump --test
```
