#!/usr/bin/env bash
# Runs every Phase 1 verification suite. From the project root: bash tests/runPhase1.sh
set -u
cd "$(dirname "$0")/.."
N="node --experimental-strip-types"
fail=0
echo "== existing suites";   for f in tests/availabilityText tests/callNotificationLogic tests/donorSearchLogic tests/iceServers tests/requestActionLock tests/requestLifecycle; do $N --test $f.test.ts 2>&1 | grep -E "^# (tests|pass|fail)" | tr '\n' ' '; echo "$f"; done
echo "== token cache";       $N --import ./tests/mocks/register.mjs --test tests/sessionStorageCache.test.ts 2>&1 | grep -E "^# (tests|pass|fail)|^not ok|keystore reads" || fail=1
echo "== providers (real React, real source)"
VERIFY_REAL=AuthContext $N --import ./tests/mocks/verify/register.mjs --test tests/phase1Providers.test.mjs 2>&1 | grep -E "^# (tests|pass|fail)|^not ok|^# restore|^ok" || fail=1
$N --import ./tests/mocks/verify/register.mjs --test tests/phase1Providers.test.mjs 2>&1 | grep -E "^# (tests|pass|fail)|^not ok|^ok" || fail=1
VERIFY_REAL=RoleContext $N --import ./tests/mocks/verify/register.mjs --test --test-name-pattern="^Role" tests/phase1Providers.test.mjs 2>&1 | grep -E "^# (tests|pass|fail)|^not ok|^ok" || fail=1
exit $fail
