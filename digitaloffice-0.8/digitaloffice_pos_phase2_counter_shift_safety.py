#!/usr/bin/env python3
"""Phase 2 patch: prevent stranded POS shifts and stale terminal state.

Run from the DigitalOffice repository root (the directory containing
 digitaloffice-0.8), or pass --root. Use --dry-run first.
"""
from __future__ import annotations

import argparse
import datetime as dt
import shutil
import sys
from pathlib import Path

PROJECT = Path("digitaloffice-0.8")
POS_CONTROLLER = PROJECT / "backend/src/main/java/work/digitaloffice/pos/PosController.java"
TEAM_SERVICE = PROJECT / "backend/src/main/java/work/digitaloffice/business/TeamService.java"
POS_TSX = PROJECT / "frontend/src/pages/app/POS.tsx"


def replace_once(source: str, old: str, new: str, label: str) -> str:
    count = source.count(old)
    if count != 1:
        raise RuntimeError(f"Expected exactly one anchor for {label}; found {count}. No files were changed.")
    return source.replace(old, new, 1)


def build_changes(root: Path) -> dict[Path, str]:
    paths = [root / POS_CONTROLLER, root / TEAM_SERVICE, root / POS_TSX]
    missing = [str(p) for p in paths if not p.is_file()]
    if missing:
        raise RuntimeError("Required project files not found:\n  " + "\n  ".join(missing))

    pos = paths[0].read_text(encoding="utf-8")
    team = paths[1].read_text(encoding="utf-8")
    ui = paths[2].read_text(encoding="utf-8")

    old_update = ''' @PutMapping("/terminals/{terminalId}") @Transactional
 public Map<String,Object> updateTerminal(@PathVariable Long businessId,@PathVariable Long terminalId,@Valid @RequestBody TerminalRequest req) {
  access.requireManager(businessId);
  List<Map<String,Object>> rows=jdbc.queryForList("UPDATE do_pos_terminals SET name=?,active=COALESCE(?,active),updated_at=now() WHERE id=? AND business_id=? RETURNING id,terminal_code AS code,name,active,created_at AS \\"createdAt\\"",req.name().trim(),req.active(),terminalId,businessId);
  if(rows.isEmpty()) throw ApiException.notFound("POS terminal");
  audit.log(businessId,CurrentUser.id(),"POS_TERMINAL",terminalId,"UPDATE",Map.of("name",req.name(),"active",req.active()==null || req.active())); return rows.get(0);
 }
'''
    new_update = ''' @PutMapping("/terminals/{terminalId}") @Transactional
 public Map<String,Object> updateTerminal(@PathVariable Long businessId,@PathVariable Long terminalId,@Valid @RequestBody TerminalRequest req) {
  access.requireManager(businessId);
  // Serialize terminal deactivation with shift opening, which locks the same terminal row.
  if(jdbc.queryForList("SELECT id FROM do_pos_terminals WHERE id=? AND business_id=? FOR UPDATE",Long.class,terminalId,businessId).isEmpty()) throw ApiException.notFound("POS terminal");
  if(Boolean.FALSE.equals(req.active()) && !jdbc.queryForList("SELECT id FROM do_pos_shifts WHERE business_id=? AND terminal_id=? AND status='OPEN' LIMIT 1",Long.class,businessId,terminalId).isEmpty())
   throw ApiException.conflict("Close the open cashier shift before deactivating this POS terminal.");
  List<Map<String,Object>> rows=jdbc.queryForList("UPDATE do_pos_terminals SET name=?,active=COALESCE(?,active),updated_at=now() WHERE id=? AND business_id=? RETURNING id,terminal_code AS code,name,active,created_at AS \\"createdAt\\"",req.name().trim(),req.active(),terminalId,businessId);
  if(rows.isEmpty()) throw ApiException.notFound("POS terminal");
  audit.log(businessId,CurrentUser.id(),"POS_TERMINAL",terminalId,"UPDATE",Map.of("name",req.name(),"active",req.active()==null || req.active())); return rows.get(0);
 }
'''
    pos = replace_once(pos, old_update, new_update, "terminal deactivation guard")

    old_open = '''  access.requirePermission(businessId, "POS"); Long userId=CurrentUser.id();
  access.requireAssignedCounter(businessId, req.terminalId());
  if(jdbc.queryForList("SELECT id FROM do_pos_terminals WHERE id=? AND business_id=? AND active=TRUE",Long.class,req.terminalId(),businessId).isEmpty()) throw ApiException.notFound("Active POS terminal");
'''
    new_open = '''  access.requirePermission(businessId, "POS"); Long userId=CurrentUser.id();
  // Lock the terminal before rechecking assignment: assignment changes and deactivation use this same lock.
  if(jdbc.queryForList("SELECT id FROM do_pos_terminals WHERE id=? AND business_id=? AND active=TRUE FOR UPDATE",Long.class,req.terminalId(),businessId).isEmpty()) throw ApiException.notFound("Active POS terminal");
  access.requireAssignedCounter(businessId, req.terminalId());
'''
    pos = replace_once(pos, old_open, new_open, "serialized shift opening")

    old_cashier = '''        if (jdbc.queryForList("SELECT id FROM do_pos_terminals WHERE id=? AND business_id=?", Long.class, terminalId, businessId).isEmpty())
            throw ApiException.notFound("POS terminal");
        BusinessUser target = members.findByBusinessIdAndUserId(businessId, userId)
                .orElseThrow(() -> ApiException.notFound("Business member"));
        if (!BusinessUser.STAFF.equals(target.getRole()))
            throw ApiException.badRequest("Only STAFF members can be assigned as cashiers");
        jdbc.update("INSERT INTO do_pos_counter_cashiers(business_id,terminal_id,user_id,active,assigned_by) VALUES(?,?,?,?,?) ON CONFLICT (business_id,terminal_id,user_id) DO UPDATE SET active=EXCLUDED.active, assigned_by=EXCLUDED.assigned_by, updated_at=now()",
                businessId, terminalId, userId, active, actor.getUserId());
'''
    new_cashier = '''        // Match openShift's terminal-row lock so a shift cannot start concurrently with unassignment.
        if (jdbc.queryForList("SELECT id FROM do_pos_terminals WHERE id=? AND business_id=? FOR UPDATE", Long.class, terminalId, businessId).isEmpty())
            throw ApiException.notFound("POS terminal");
        BusinessUser target = members.findByBusinessIdAndUserId(businessId, userId)
                .orElseThrow(() -> ApiException.notFound("Business member"));
        if (!BusinessUser.STAFF.equals(target.getRole()))
            throw ApiException.badRequest("Only STAFF members can be assigned as cashiers");
        if (!active && !jdbc.queryForList("SELECT id FROM do_pos_shifts WHERE business_id=? AND terminal_id=? AND opened_by=? AND status='OPEN' LIMIT 1",
                Long.class, businessId, terminalId, userId).isEmpty())
            throw ApiException.conflict("Close this cashier's open shift before removing the counter assignment.");
        jdbc.update("INSERT INTO do_pos_counter_cashiers(business_id,terminal_id,user_id,active,assigned_by) VALUES(?,?,?,?,?) ON CONFLICT (business_id,terminal_id,user_id) DO UPDATE SET active=EXCLUDED.active, assigned_by=EXCLUDED.assigned_by, updated_at=now()",
                businessId, terminalId, userId, active, actor.getUserId());
'''
    team = replace_once(team, old_cashier, new_cashier, "cashier unassignment guard")

    ui = replace_once(
        ui,
        """  useEffect(() => {
    if (!terminalId || !business) { setShift(null); return; }
    api<Record<string, unknown>>(biz(`/pos/shifts/active?terminalId=${terminalId}`))
      .then(s => setShift(s.id ? s as unknown as Shift : null)).catch(e => setError(errorMessage(e)));
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [terminalId, business?.id]);
""",
        """  useEffect(() => {
    let alive = true;
    // Clear the previous terminal's shift immediately; ignore responses from superseded requests.
    setShift(null);
    setCashSummary(null);
    setClosingCash('');
    if (!terminalId || !business) return () => { alive = false; };
    api<Record<string, unknown>>(biz(`/pos/shifts/active?terminalId=${terminalId}`))
      .then(s => { if (alive) setShift(s.id ? s as unknown as Shift : null); })
      .catch(e => { if (alive) setError(errorMessage(e)); });
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
    return () => { alive = false; };
  }, [terminalId, business?.id]);
""",
        "terminal switch stale-response guard",
    )

    return {paths[0]: pos, paths[1]: team, paths[2]: ui}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd(), help="Repository root containing digitaloffice-0.8")
    parser.add_argument("--dry-run", action="store_true", help="Validate patch anchors without writing files")
    args = parser.parse_args()
    root = args.root.resolve()
    try:
        changes = build_changes(root)
        print("Phase 2 preflight passed. Exact source anchors found:")
        for path in changes:
            print(f"  OK {path.relative_to(root)}")
        if args.dry_run:
            print("DRY RUN: no files changed.")
            return 0
        stamp = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
        backups = []
        for path in changes:
            backup = path.with_name(path.name + f".phase2.bak_{stamp}")
            shutil.copy2(path, backup)
            backups.append(backup)
        try:
            for path, content in changes.items():
                path.write_text(content, encoding="utf-8", newline="\n")
        except Exception:
            for path, backup in zip(changes, backups):
                shutil.copy2(backup, path)
            raise
        print("Phase 2 patch applied successfully.")
        print("Backups:")
        for backup in backups:
            print(f"  {backup.relative_to(root)}")
        print("No database migration is required for Phase 2.")
        return 0
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

