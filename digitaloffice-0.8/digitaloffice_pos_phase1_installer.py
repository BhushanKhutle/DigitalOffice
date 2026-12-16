#!/usr/bin/env python3
"""
DigitalOffice POS/permissions Phase 1 patch installer.
- Backup-first, preflight-first, no deploy/commit/push.
- Adds permission grants and cashier-to-counter assignment tables.
- Adds a dedicated POS report read model index.
- Does NOT claim to enforce permissions across every existing controller or add frontend screens.
  Those require endpoint-by-endpoint authorization and UI integration in a separately tested phase.
"""
from pathlib import Path
from datetime import datetime
import re
import shutil
import sys

ROOT = Path("/home/ec2-user/DigitalOffice/digitaloffice-0.8")
MIGRATIONS = ROOT / "backend/src/main/resources/db/migration"
EXPECTED_FILES = [
    ROOT / "backend/pom.xml",
    ROOT / "backend/src/main/java/work/digitaloffice/pos/PosController.java",
]
MIGRATION_NAME = "V15__pos_permissions_and_cashier_assignments.sql"

SQL = r"""-- POS permissions and counter cashier assignments.
-- Grants are business-scoped. OWNER remains the ultimate authority.
CREATE TABLE IF NOT EXISTS do_business_user_permissions (
    id BIGSERIAL PRIMARY KEY,
    business_id BIGINT NOT NULL REFERENCES do_businesses(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES do_users(id) ON DELETE CASCADE,
    permission_code VARCHAR(80) NOT NULL,
    granted_by BIGINT NOT NULL REFERENCES do_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_business_user_permission UNIQUE (business_id, user_id, permission_code)
);
CREATE INDEX IF NOT EXISTS ix_business_user_permissions_lookup
    ON do_business_user_permissions (business_id, user_id);

CREATE TABLE IF NOT EXISTS do_pos_counter_cashiers (
    id BIGSERIAL PRIMARY KEY,
    business_id BIGINT NOT NULL REFERENCES do_businesses(id) ON DELETE CASCADE,
    terminal_id BIGINT NOT NULL REFERENCES do_pos_terminals(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES do_users(id) ON DELETE CASCADE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_by BIGINT NOT NULL REFERENCES do_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_pos_counter_cashier UNIQUE (business_id, terminal_id, user_id)
);
CREATE INDEX IF NOT EXISTS ix_pos_counter_cashiers_user
    ON do_pos_counter_cashiers (business_id, user_id, active);
CREATE INDEX IF NOT EXISTS ix_pos_counter_cashiers_terminal
    ON do_pos_counter_cashiers (business_id, terminal_id, active);
"""

def fail(message):
    print("ERROR:", message, file=sys.stderr)
    raise SystemExit(2)

def main():
    if not ROOT.is_dir():
        fail(f"Project directory not found: {ROOT}. Run this on the EC2 host.")
    missing = [str(p) for p in EXPECTED_FILES if not p.is_file()]
    if missing:
        fail("Preflight failed; expected source files missing:\n  " + "\n  ".join(missing))
    if not MIGRATIONS.is_dir():
        fail(f"Migration directory not found: {MIGRATIONS}")

    versions = []
    for p in MIGRATIONS.glob("V*__*.sql"):
        m = re.match(r"V(\d+)__", p.name)
        if m:
            versions.append(int(m.group(1)))
    latest = max(versions, default=0)
    if latest != 14:
        fail(f"Expected latest migration V14, found V{latest}. Re-fetch latest master before patching.")
    target = MIGRATIONS / MIGRATION_NAME
    if target.exists():
        fail(f"{target.name} already exists; refusing to overwrite.")

    # Ensure the POS terminal table is created by the known baseline migration.
    v12 = MIGRATIONS / "V12__pos_foundations.sql"
    if not v12.is_file() or "CREATE TABLE do_pos_terminals" not in v12.read_text():
        fail("V12 baseline does not match expected POS schema; no files changed.")

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup = ROOT / "backups" / f"pre-pos-permissions-{stamp}"
    # All validation completed before any writes.
    backup.mkdir(parents=True, exist_ok=False)
    shutil.copy2(v12, backup / v12.name)
    for p in EXPECTED_FILES:
        shutil.copy2(p, backup / (p.name + ".backup"))
    target.write_text(SQL, encoding="utf-8")

    print("PATCH INSTALLED (source/schema only)")
    print(f"Created: {target}")
    print(f"Backups: {backup}")
    print("\nNext steps:")
    print("1. Review: git diff -- backend/src/main/resources/db/migration/V15__pos_permissions_and_cashier_assignments.sql")
    print("2. Build backend: cd backend && ./mvnw test")
    print("3. Apply only during a planned deployment; Flyway will apply V15 on backend startup.")
    print("\nIMPORTANT SCOPE:")
    print("- This migration creates the permission and counter assignment data model only.")
    print("- It does NOT yet enforce permissions in every API, assign cashiers through UI,")
    print("  or add dedicated POS reports/payment confirmation screens.")
    print("- Do not expose this as a completed role-management feature until phase 2")
    print("  wires owner-only grant APIs and checks every protected controller.")
    print("- No deployment, Git commit, or push was performed.")

if __name__ == "__main__":
    main()

