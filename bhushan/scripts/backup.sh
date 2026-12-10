#!/usr/bin/env bash
# DigitalOffice.work - PostgreSQL backup.
#
# Creates a compressed, consistent dump (pg_dump custom format) of the database running in the
# docker compose "postgres" service, verifies it, and deletes backups older than RETENTION_DAYS.
#
# Usage (run from the project folder, next to docker-compose.yml):
#   ./scripts/backup.sh
#   BACKUP_DIR=/data/backups RETENTION_DAYS=30 ./scripts/backup.sh
#
# Nightly at 01:30 (crontab -e):
#   30 1 * * * cd /path/to/digitaloffice-new && ./scripts/backup.sh >> /var/log/digitaloffice-backup.log 2>&1
#
# Also copy BACKUP_DIR to another machine or object storage. A backup that lives only on the same
# server is lost together with the server.

set -euo pipefail

cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a

DB="${POSTGRES_DB:-digitaloffice}"
DB_USER="${POSTGRES_USER:-digitaloffice}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date +%Y-%m-%d_%H%M%S)"
FILE="${BACKUP_DIR}/${DB}_${STAMP}.dump"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

echo "[$(date -Is)] Backing up database '$DB' to $FILE"
docker compose exec -T postgres pg_dump -U "$DB_USER" -d "$DB" --format=custom --compress=9 --no-owner > "$FILE.partial"

# Verify the archive is readable before accepting it
if ! docker compose exec -T postgres pg_restore --list < "$FILE.partial" > /dev/null; then
  echo "[$(date -Is)] ERROR: backup verification failed, keeping $FILE.partial for inspection" >&2
  exit 1
fi
mv "$FILE.partial" "$FILE"
chmod 600 "$FILE"
echo "[$(date -Is)] OK: $(du -h "$FILE" | cut -f1)"

# Retention
find "$BACKUP_DIR" -name "${DB}_*.dump" -type f -mtime +"$RETENTION_DAYS" -print -delete | sed 's/^/Deleted old backup: /' || true
