#!/usr/bin/env bash
# DigitalOffice.work - emergency password reset (e.g. the owner forgot the password and email is not configured).
#
#   ./scripts/reset-password.sh owner@example.com
#
# Prints a temporary password. The user must choose a new password at the next sign-in, and all their existing
# sessions are signed out. Runs a short second copy of the backend inside the running backend container
# (no web server, same database settings). The action is written to the audit log.

set -euo pipefail
cd "$(dirname "$0")/.."

ID="${1:-}"
if [ -z "$ID" ]; then
  echo "Usage: $0 <user ID / email>" >&2
  exit 1
fi
if ! [[ "$ID" =~ ^[A-Za-z0-9][A-Za-z0-9._@+-]{2,99}$ ]]; then
  echo "Invalid user ID: $ID" >&2
  exit 1
fi

# --server.port=0: the second copy listens on a random internal port and exits as soon as the reset is done.
docker compose exec -T backend java -XX:MaxRAMPercentage=25 -Duser.timezone=Asia/Kolkata -jar /app/app.jar \
  --server.port=0 \
  --management.server.port=-1 \
  --spring.main.banner-mode=off \
  --logging.level.root=WARN \
  --app.reset-password-for="$ID"
