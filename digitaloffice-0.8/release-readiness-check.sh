#!/usr/bin/env bash
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
MIGRATIONS="$BACKEND/src/main/resources/db/migration"
FAILED=0
WARNINGS=0
pass() { printf '[PASS] %s\n' "$1"; }
fail() { printf '[FAIL] %s\n' "$1"; FAILED=$((FAILED + 1)); }
warn() { printf '[WARN] %s\n' "$1"; }

check_cmd() {
  if command -v "$1" >/dev/null 2>&1; then pass "$1 is installed"; return 0; fi
  fail "$1 is not installed"; return 1
}

echo "DigitalOffice release-readiness check"
echo "Project: $ROOT"
echo

for f in "$BACKEND/pom.xml" "$FRONTEND/package.json" "$ROOT/docker-compose.yml" "$MIGRATIONS/V17__pos_checkout_change_due.sql"; do
  if [ -f "$f" ]; then pass "required file exists: ${f#"$ROOT"/}"; else fail "missing required file: ${f#"$ROOT"/}"; fi
done

if check_cmd java; then
  JAVA_VERSION="$(java -version 2>&1 | awk -F '"' '/version/ {print $2; exit}')"
  JAVA_MAJOR="$(printf '%s' "$JAVA_VERSION" | awk -F. '{if ($1 == 1) print $2; else print $1}')"
  if [ "${JAVA_MAJOR:-0}" -ge 21 ] 2>/dev/null; then pass "Java runtime major version is $JAVA_MAJOR"; else fail "Java 21+ required; detected ${JAVA_VERSION:-unknown}"; fi
fi

if check_cmd mvn; then
  MVN_VERSION="$(mvn -version 2>&1 | awk '/Java version:/ {print $3; exit}')"
  MVN_MAJOR="$(printf '%s' "$MVN_VERSION" | awk -F. '{if ($1 == 1) print $2; else print $1}')"
  if [ "${MVN_MAJOR:-0}" -ge 21 ] 2>/dev/null; then pass "Maven runs on Java $MVN_MAJOR"; else fail "Maven must run on JDK 21+; detected ${MVN_VERSION:-unknown}"; fi
fi

if check_cmd node; then
  NODE_VERSION="$(node --version | sed 's/^v//')"
  NODE_MAJOR="${NODE_VERSION%%.*}"
  if [ "${NODE_MAJOR:-0}" -ge 20 ] 2>/dev/null; then pass "Node.js major version is $NODE_MAJOR"; else fail "Node.js 20+ required; detected $NODE_VERSION"; fi
fi
check_cmd npm || true

if [ -d "$MIGRATIONS" ]; then
  DUPLICATES="$(find "$MIGRATIONS" -maxdepth 1 -type f -name 'V*__*.sql' -printf '%f\n' 2>/dev/null | sed -E 's/^(V[^_]+)__.*$/\1/' | sort | uniq -d)"
  if [ -z "$DUPLICATES" ]; then pass "Flyway migration versions are unique"; else fail "duplicate Flyway migration versions: $DUPLICATES"; fi
fi

if command -v git >/dev/null 2>&1 && git -C "$ROOT" rev-parse --show-toplevel >/dev/null 2>&1; then
  if git -C "$ROOT" diff --check; then pass "git diff --check"; else fail "git diff --check found whitespace errors"; fi
  if git -C "$ROOT" ls-files --error-unmatch .env >/dev/null 2>&1; then
    fail ".env is tracked by Git; review and remove it from version control safely"
  else
    pass ".env is not tracked by Git"
  fi
else
  warn "Git metadata unavailable; skipped diff and tracked-secret checks"
fi

if [ "${1:-}" = "--build" ]; then
  if ! command -v mvn >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
    fail "--build requires Maven and npm"
  else
    echo
    echo "Running backend verification..."
    if (cd "$BACKEND" && mvn --batch-mode --no-transfer-progress clean verify); then pass "backend clean verify"; else fail "backend clean verify"; fi
    echo
    echo "Running frontend production build..."
    if (cd "$FRONTEND" && npm run build); then pass "frontend production build"; else fail "frontend production build"; fi
  fi
elif [ "${1:-}" != "" ]; then
  echo "Usage: $0 [--build]"
  exit 2
fi

echo
printf 'Result: %s failure(s), %s warning(s)\n' "$FAILED" "$WARNINGS"
if [ "$FAILED" -gt 0 ]; then exit 1; fi
exit 0
