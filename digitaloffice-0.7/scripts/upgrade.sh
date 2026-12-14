#!/usr/bin/env bash
# DigitalOffice.work - safe upgrade: backup -> build -> start -> wait for health.
#
# Run from the project folder (next to docker-compose.yml), AFTER the new code is checked out and .env is updated:
#   ./scripts/upgrade.sh                 # plain HTTP (dev stack / localhost only)
#   ./scripts/upgrade.sh --tls           # with docker-compose.tls.yml (HTTPS pilot)
#
# The database migration (Flyway) runs when the new backend starts. A backup is taken first; if the
# backup fails, nothing is rebuilt or restarted. Rollback = ./scripts/restore.sh <backup file> with the
# previous code checked out.

set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose -f docker-compose.yml)
if [ "${1:-}" = "--tls" ]; then
  COMPOSE+=(-f docker-compose.tls.yml)
fi

[ -f .env ] || { echo "ERROR: .env not found. Copy .env.example to .env and fill it in." >&2; exit 1; }
set -a; . ./.env; set +a

# Safety: the volume named in .env must already exist, otherwise compose would silently create an EMPTY database.
VOL="${PGDATA_VOLUME:-digitaloffice_pgdata}"
if ! docker volume inspect "$VOL" > /dev/null 2>&1; then
  echo "ERROR: database volume '$VOL' does not exist." >&2
  echo "Existing volumes:" >&2
  docker volume ls --format '{{.Name}}' | grep -i pgdata >&2 || true
  echo "Set PGDATA_VOLUME in .env to the existing one. (For a brand-new install create it first: docker volume create $VOL)" >&2
  exit 1
fi

echo "== 1/4 Backup (before migration)"
if "${COMPOSE[@]}" ps --status running postgres 2>/dev/null | grep -q postgres; then
  ./scripts/backup.sh
else
  echo "ERROR: postgres of project '${COMPOSE_PROJECT_NAME:-digitaloffice}' is not running, so no backup can be taken." >&2
  echo "If the old stack runs under a different project name, back it up first with:" >&2
  echo "  docker exec <old-postgres-container> pg_dump -U ${POSTGRES_USER:-digitaloffice} -d ${POSTGRES_DB:-digitaloffice} -Fc > backups/pre-upgrade.dump" >&2
  echo "then re-run with SKIP_BACKUP=1 ./scripts/upgrade.sh" >&2
  [ "${SKIP_BACKUP:-0}" = "1" ] || exit 1
  echo "SKIP_BACKUP=1 set - continuing without a new backup."
fi

echo "== 2/4 Build images (backend unit tests and frontend type check run inside the build)"
"${COMPOSE[@]}" build

echo "== 3/4 Start"
"${COMPOSE[@]}" up -d

echo "== 4/4 Wait for health (up to 5 minutes)"
for i in $(seq 1 60); do
  b=$(docker inspect -f '{{.State.Health.Status}}' "$("${COMPOSE[@]}" ps -q backend)" 2>/dev/null || echo unknown)
  f=$(docker inspect -f '{{.State.Health.Status}}' "$("${COMPOSE[@]}" ps -q frontend)" 2>/dev/null || echo unknown)
  echo "  backend=$b frontend=$f"
  if [ "$b" = "healthy" ] && [ "$f" = "healthy" ]; then
    echo "OK: upgrade complete."
    "${COMPOSE[@]}" ps
    exit 0
  fi
  sleep 5
done
echo "ERROR: services did not become healthy. Check: ${COMPOSE[*]} logs --tail=200 backend" >&2
exit 1
