#!/usr/bin/env python3
from pathlib import Path

ROOT = Path.cwd()
BACKEND = ROOT / "backend/src/main/java/work/digitaloffice"
FRONTEND = ROOT / "frontend/src"
DOCS = ROOT / "docs"

def need(path):
    if not path.is_file():
        raise SystemExit(f"Missing expected file: {path}")
    return path.read_text(encoding="utf-8")

def put(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    existed = path.exists()
    path.write_text(content, encoding="utf-8")
    print(("UPDATED " if existed else "CREATED ") + str(path.relative_to(ROOT)))

controller = BACKEND / "audit/AuditLogController.java"
if not controller.exists():
    put(controller, r'''package work.digitaloffice.audit;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.business.BusinessUser;

/** Owner-only, read-only view of the append-only business audit trail. */
@RestController
@RequestMapping("/api/businesses/{businessId}/audit-logs")
public class AuditLogController {
    private static final int MAX_SIZE = 200;
    private final JdbcTemplate jdbc;
    private final BusinessAccessService access;

    public AuditLogController(JdbcTemplate jdbc, BusinessAccessService access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Map<String, Object> list(
            @PathVariable Long businessId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to) {
        access.requireRole(businessId, BusinessUser.OWNER);

        int safePage = Math.max(0, page);
        int safeSize = Math.min(MAX_SIZE, Math.max(1, size));
        String e = blankToNull(entityType);
        String a = blankToNull(action);
        String f = blankToNull(from);
        String t = blankToNull(to);

        String where = " WHERE a.business_id = ? "
                + "AND (CAST(? AS VARCHAR) IS NULL OR a.entity_type = CAST(? AS VARCHAR)) "
                + "AND (CAST(? AS VARCHAR) IS NULL OR a.action = CAST(? AS VARCHAR)) "
                + "AND (CAST(? AS DATE) IS NULL OR a.created_at >= CAST(? AS DATE)) "
                + "AND (CAST(? AS DATE) IS NULL OR a.created_at < CAST(? AS DATE) + INTERVAL '1 day') ";
        Object[] filters = { businessId, e, e, a, a, f, f, t, t };
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM do_audit_logs a " + where, Long.class, filters);

        String sql = "SELECT a.id, a.created_at AS \"createdAt\", a.user_id AS \"userId\", "
                + "COALESCE(NULLIF(u.display_name, ''), u.email, 'Unknown user') AS \"userName\", "
                + "u.email AS \"userEmail\", a.entity_type AS \"entityType\", "
                + "a.entity_id AS \"entityId\", a.action, a.details::text AS details "
                + "FROM do_audit_logs a LEFT JOIN do_users u ON u.id = a.user_id "
                + where + "ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?";
        Object[] args = { businessId, e, e, a, a, f, f, t, t, safeSize, (long) safePage * safeSize };
        List<Map<String, Object>> items = jdbc.queryForList(sql, args);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("page", safePage);
        result.put("size", safeSize);
        result.put("total", total == null ? 0L : total);
        result.put("pages", total == null || total == 0 ? 0 : (int) Math.ceil(total / (double) safeSize));
        return result;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
''')
else:
    print("SKIP existing backend AuditLogController.java")

page = FRONTEND / "pages/app/AuditLogs.tsx"
if not page.exists():
    put(page, r'''import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, PageHeader, Spinner, Td, Th } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBizPath, useBusiness } from '../../lib/business';

interface AuditItem {
  id: number; createdAt: string; userId: number | null; userName: string;
  userEmail?: string | null; entityType: string; entityId: number | null;
  action: string; details: string | null;
}
interface AuditResult { items: AuditItem[]; page: number; size: number; total: number; pages: number }
const PAGE_SIZE = 50;
const dateTime = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
};

export default function AuditLogs() {
  const { business, role } = useBusiness();
  const biz = useBizPath();
  const [page, setPage] = useState(0);
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [result, setResult] = useState<AuditResult | null>(null);
  const [error, setError] = useState('');

  const query = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
    if (entityType.trim()) p.set('entityType', entityType.trim().toUpperCase());
    if (action.trim()) p.set('action', action.trim().toUpperCase());
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    return p.toString();
  }, [page, entityType, action, from, to]);

  useEffect(() => {
    if (!business) return;
    let cancelled = false;
    setError('');
    setResult(null);
    api<AuditResult>(biz(`/audit-logs?${query}`))
      .then((data) => { if (!cancelled) setResult(data); })
      .catch((e) => { if (!cancelled) setError(errorMessage(e)); });
    return () => { cancelled = true; };
  }, [business?.id, query]);

  const clearFilters = () => {
    setPage(0); setEntityType(''); setAction(''); setFrom(''); setTo('');
  };

  if (role !== 'OWNER') return <Alert>Audit logs are available to the business owner only.</Alert>;

  return (
    <>
      <PageHeader title="Audit Log" subtitle="Read-only history of recorded changes and financial operations." />
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm"><span className="mb-1 block text-slate-600">Entity type</span>
            <input className="w-full rounded-md border border-slate-300 px-3 py-2" value={entityType}
              onChange={(e) => { setPage(0); setEntityType(e.target.value); }} placeholder="INVOICE, PURCHASE..." />
          </label>
          <label className="text-sm"><span className="mb-1 block text-slate-600">Action</span>
            <input className="w-full rounded-md border border-slate-300 px-3 py-2" value={action}
              onChange={(e) => { setPage(0); setAction(e.target.value); }} placeholder="CREATED, UPDATED..." />
          </label>
          <label className="text-sm"><span className="mb-1 block text-slate-600">From</span>
            <input type="date" className="w-full rounded-md border border-slate-300 px-3 py-2" value={from}
              onChange={(e) => { setPage(0); setFrom(e.target.value); }} />
          </label>
          <label className="text-sm"><span className="mb-1 block text-slate-600">To</span>
            <input type="date" className="w-full rounded-md border border-slate-300 px-3 py-2" value={to}
              onChange={(e) => { setPage(0); setTo(e.target.value); }} />
          </label>
          <div className="flex items-end"><Button variant="secondary" onClick={clearFilters}>Clear filters</Button></div>
        </div>
      </Card>
      {error && <Alert>{error}</Alert>}
      {!error && !result && <Spinner />}
      {result && (
        <>
          <div className="mb-2 text-sm text-slate-500">
            {result.total.toLocaleString()} audit entries · Page {result.pages === 0 ? 0 : result.page + 1} of {result.pages}
          </div>
          <Card>
            <div className="-m-5 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr><Th>When</Th><Th>User</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th></tr></thead>
                <tbody>
                  {result.items.map((item) => (
                    <tr key={item.id} className="border-t border-slate-100 align-top">
                      <Td><span className="whitespace-nowrap">{dateTime(item.createdAt)}</span></Td>
                      <Td><div className="font-medium">{item.userName}</div><div className="text-xs text-slate-500">{item.userEmail || (item.userId ? `User #${item.userId}` : 'System')}</div></Td>
                      <Td><span className="font-medium">{item.action}</span></Td>
                      <Td><div>{item.entityType}</div><div className="text-xs text-slate-500">#{item.entityId ?? '—'}</div></Td>
                      <Td><details className="max-w-md"><summary className="cursor-pointer text-indigo-700">View details</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-2 text-xs">{item.details || 'No additional details'}</pre></details></Td>
                    </tr>
                  ))}
                  {result.items.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-sm text-slate-500">No audit entries match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="flex items-center justify-between">
            <Button variant="secondary" disabled={page <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</Button>
            <span className="text-sm text-slate-500">Showing {result.items.length} of {result.total}</span>
            <Button variant="secondary" disabled={page + 1 >= result.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </>
      )}
    </>
  );
}
''')
else:
    print("SKIP existing frontend AuditLogs.tsx")

layout = FRONTEND / "components/AppLayout.tsx"
s = need(layout)
if "owner?: boolean;" not in s:
    s = s.replace("  manager?: boolean;\n", "  manager?: boolean;\n  /** OWNER only */\n  owner?: boolean;\n", 1)
if "label: 'Audit Log'" not in s:
    anchor = "      { to: '/app/team', label: 'Team', icon: 'users' },\n"
    if anchor not in s: raise SystemExit("Could not find Team navigation item")
    s = s.replace(anchor, anchor + "      { to: '/app/audit-logs', label: 'Audit Log', icon: 'inbox', owner: true },\n", 1)
if "(!i.owner || role === 'OWNER')" not in s:
    old = "const visible = (i: NavItem) => (!i.manager || isManager) && (!i.financial || canViewFinancials);"
    if old not in s: raise SystemExit("Could not find navigation visibility predicate")
    s = s.replace(old, "const visible = (i: NavItem) => (!i.manager || isManager) && (!i.financial || canViewFinancials) && (!i.owner || role === 'OWNER');", 1)
put(layout, s)

app = FRONTEND / "App.tsx"
s = need(app)
if "const AuditLogs = lazy(" not in s:
    anchor = "const Reports = lazy(() => import('./pages/app/Reports'));\n"
    if anchor not in s: raise SystemExit("Could not find Reports lazy import")
    s = s.replace(anchor, anchor + "const AuditLogs = lazy(() => import('./pages/app/AuditLogs'));\n", 1)
if '<Route path="audit-logs"' not in s:
    anchor = '              <Route path="reports" element={<Reports />} />\n'
    if anchor not in s: raise SystemExit("Could not find reports route")
    s = s.replace(anchor, anchor + '              <Route path="audit-logs" element={<AuditLogs />} />\n', 1)
put(app, s)

handoff = DOCS / "HANDOFF.md"
s = need(handoff)
if "P1.3 - Audit Log Viewer" not in s:
    current = "## Current step (resume here)\n"
    if current in s:
        s = s.replace(current, current +
            "**P1.3 - Audit Log Viewer (owner-only)**: patch prepared; awaiting build, smoke and browser verification. "
            "Reuses existing `do_audit_logs` and `AuditService`; no migration is planned.\n\n", 1)
    s = s.replace("**P1.1 - Reverse a wrongly recorded payment (V11)**: approved, **code written, NOT yet built / deployed / tested.**",
                  "**P1.1 - Reverse a wrongly recorded payment (V11)**: deployed (user-confirmed).")
    s = s.replace("| P1.1 | Reverse wrong payments (invoice / supplier / salary) - V11 | code written, untested |",
                  "| P1.1 | Reverse wrong payments (invoice / supplier / salary) - V11 | deployed (user-confirmed) |")
    s = s.replace("Migrations so far: V1-V10 applied on dev; **V11 written, not yet deployed**.",
                  "Migrations so far: V1-V11 applied on dev (V11 user-confirmed deployed). P1.2 introduced no migration.")
    s = s.replace("| P1.2 | Real profit report (invoices - credit notes - purchases - expenses) | **next: inspect + plan, then approval** |",
                  "| P1.2 | Real profit report (invoices - credit notes - purchases - expenses) | complete (user-confirmed: 180 passed, 0 failed) |")
    s = s.replace("| P1.3 | Audit log viewer (owner) | later |",
                  "| P1.3 | Audit log viewer (owner) | patch prepared; awaiting build / test / browser verification |")
    s = s.replace("We stopped at P1.1 (payment reversal, V11): code written, not yet deployed.",
                  "P1.1 is user-confirmed deployed and P1.2 is user-confirmed complete (180 passed, 0 failed). Current step is P1.3 (owner-only Audit Log Viewer).")
    put(handoff, s)
else:
    print("SKIP handoff: P1.3 status already present")

note = DOCS / "P1_3_AUDIT_LOG_VIEWER.md"
if not note.exists():
    note_text = r'''# P1.3 - Owner Audit Log Viewer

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
'''
    put(note, note_text)
else:
    print("SKIP existing P1.3 doc")

print("P1.3 patch applied. No build, tests, migration, database write, or deployment was run.")

