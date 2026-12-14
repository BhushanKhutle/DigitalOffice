#!/usr/bin/env bash
# DigitalOffice.work - restore a backup made by scripts/backup.sh.
#
#   ./scripts/restore.sh backups/digitaloffice_2026-12-10_013000.dump            # restore into the live DB (asks first)
#   ./scripts/restore.sh backups/digitaloffice_2026-12-10_013000.dump --test     # restore into a scratch DB only
#
# --test restores into "<db>_restore_test", prints row counts of key tables and drops it again.
# Run it regularly: a backup you have never restored is not a backup.

set -euo pipefail

cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a

FILE="${1:-}"
MODE="${2:-}"
DB="${POSTGRES_DB:-digitaloffice}"
DB_USER="${POSTGRES_USER:-digitaloffice}"

if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "Usage: $0 <backup.dump> [--test]" >&2
  exit 1
fi

psql() { docker compose exec -T postgres psql -U "$DB_USER" -v ON_ERROR_STOP=1 "$@"; }

if [ "$MODE" = "--test" ]; then
  TEST_DB="${DB}_restore_test"
  echo "Restoring $FILE into scratch database $TEST_DB ..."
  psql -d postgres -c "DROP DATABASE IF EXISTS \"$TEST_DB\";" -c "CREATE DATABASE \"$TEST_DB\";"
  docker compose exec -T postgres pg_restore -U "$DB_USER" -d "$TEST_DB" --no-owner < "$FILE"
  echo "Row counts in the restored copy:"
  psql -d "$TEST_DB" -c "SELECT 'businesses' t, COUNT(*) FROM do_businesses UNION ALL SELECT 'customers', COUNT(*) FROM do_customers
    UNION ALL SELECT 'products', COUNT(*) FROM do_products UNION ALL SELECT 'invoices', COUNT(*) FROM do_invoices
    UNION ALL SELECT 'purchases', COUNT(*) FROM do_purchases UNION ALL SELECT 'stock_movements', COUNT(*) FROM do_stock_movements
    UNION ALL SELECT 'employees', COUNT(*) FROM do_employees;"
  psql -d postgres -c "DROP DATABASE \"$TEST_DB\";"
  echo "Restore test OK."
  exit 0
fi

echo "WARNING: this REPLACES all data in database '$DB' with the contents of $FILE."
read -r -p "Type the database name to continue: " CONFIRM
[ "$CONFIRM" = "$DB" ] || { echo "Aborted."; exit 1; }

echo "Taking a safety backup of the current data first ..."
./scripts/backup.sh

echo "Stopping the backend ..."
docker compose stop backend

echo "Restoring ..."
psql -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB' AND pid <> pg_backend_pid();" \
  -c "DROP DATABASE \"$DB\";" -c "CREATE DATABASE \"$DB\" OWNER \"$DB_USER\";"
docker compose exec -T postgres pg_restore -U "$DB_USER" -d "$DB" --no-owner < "$FILE"

echo "Starting the backend ..."
docker compose start backend
echo "Restore complete."
