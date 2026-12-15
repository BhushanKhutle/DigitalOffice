# P1.3 - Owner Audit Log Viewer

## Scope
Adds a read-only page at `/app/audit-logs` and API endpoint:
`GET /api/businesses/{businessId}/audit-logs`.

Returns newest entries first with user identity, entity type/id, action, timestamp and
JSON details. Supports pagination (50 default, 200 maximum) and optional filters for
entity type, action, from date and to date.

## Access control
The backend calls `access.requireRole(businessId, BusinessUser.OWNER)`.
The sidebar hides the page from non-owners, but backend authorization is authoritative.
Admins and staff should receive 403.

## Data and migration
Reuses existing append-only `do_audit_logs` and `AuditService`.
No Flyway migration or write endpoint is added. Details are rendered as text.

## Verification required
1. `git diff --check`
2. `cd backend && mvn test`
3. `cd frontend && npm run build`
4. Run the existing smoke suite against the upgraded application.
5. As OWNER, verify page, filters, paging, user attribution and details.
6. As ADMIN and STAFF, verify API returns 403 and navigation is hidden.
7. Verify business isolation: one business owner cannot read another business's logs.
8. Verify empty results render the empty state.

Do not mark P1.3 deployed until checks are run and reviewed.
