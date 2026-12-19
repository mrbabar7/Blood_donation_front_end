#!/usr/bin/env bash
# Phase 2 verification. From the project root: bash tests/runPhase2.sh   (also runs Phase 1)
set -u
cd "$(dirname "$0")/.."
N="node --experimental-strip-types"
fail=0
echo "== pure logic (request sharing, coalescer, focus policy, avatar thumbnails)"
for f in requestSharing coalescer focusPolicy imageUrl requestListState; do $N --test tests/$f.test.ts 2>&1 | grep -E "^# (tests|pass|fail)|^not ok" | tr '\n' ' '; echo "$f"; done
echo "== donor search store (real slice, Redux stand-in, slow storage)"
EXPECT=new SLICE_ROOT=src/store node --import ./tests/mocks/store/register.mjs --test tests/donorSearchStore.test.mjs 2>&1 | grep -E "MEASURE|^# (tests|pass|fail)|^not ok" || fail=1
echo "== useFocusRefresh under real React"
node --experimental-strip-types --import ./tests/mocks/verify/register.mjs --test tests/phase2Hooks.test.mjs 2>&1 | grep -E "^# (tests|pass|fail)|^not ok" | tr '\n' ' ' ; echo
echo "== Phase 3: request actions, status groups, deep links, en/ur parity (real modules)"
node --experimental-strip-types --import ./tests/mocks/verify/register.mjs --test tests/phase3Requests.test.mjs 2>&1 | grep -E "^# (tests|pass|fail)|^not ok" | tr '\n' ' ' ; echo
echo "== Phase 1 regression suite"
bash tests/runPhase1.sh 2>&1 | grep -E "^# (tests|pass|fail)|^not ok" | tr '\n' ' '; echo
exit $fail
