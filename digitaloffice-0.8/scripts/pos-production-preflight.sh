#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
MIGRATIONS="$BACKEND/src/main/resources/db/migration"

fail() { echo "FAIL: $1" >&2; exit 1; }
pass() { echo "PASS: $1"; }

[[ -f "$BACKEND/pom.xml" ]] || fail "Backend pom.xml missing"
[[ -f "$FRONTEND/package.json" ]] || fail "Frontend package.json missing"
pass "Project structure"

command -v java >/dev/null 2>&1 || fail "Java missing"
JAVA_VERSION="$(java -version 2>&1 | awk -F '"' '/version/ {print $2; exit}')"
JAVA_MAJOR="${JAVA_VERSION%%.*}"
[[ "$JAVA_MAJOR" == "21" ]] || fail "Java 21 required; detected $JAVA_VERSION"
pass "Java 21"

command -v mvn >/dev/null 2>&1 || fail "Maven missing"
command -v node >/dev/null 2>&1 || fail "Node.js missing"
command -v npm >/dev/null 2>&1 || fail "npm missing"
pass "Maven and Node.js available"

V16="$MIGRATIONS/V16__pos_checkout_request_fingerprint.sql"
[[ -f "$V16" ]] || fail "V16 migration missing"
grep -Eiq 'request_hash' "$V16" || fail "request_hash missing from V16"
pass "POS fingerprint migration"

DUPLICATES="$(find "$MIGRATIONS" -maxdepth 1 -type f -name 'V*__*.sql' -printf '%f\n' | sed -E 's/^V([^_]+)__.*$/\1/' | sort | uniq -d || true)"
[[ -z "$DUPLICATES" ]] || fail "Duplicate Flyway versions: $DUPLICATES"
pass "Flyway migration versions"

git -C "$ROOT" diff --check || fail "Git whitespace check failed"
pass "Git diff check"

echo
echo "Preflight checks passed."
echo "Staging smoke tests, timezone verification, Flyway review and rollback planning are still required."
