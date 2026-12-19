#!/usr/bin/env bash
# Batch 6 verification (chat / calls / notifications pagination). From the project root: bash tests/runBatch6.sh
set -u
cd "$(dirname "$0")/.."
N="node --experimental-strip-types"
fail=0
run() { # name, command...
  local name="$1"; shift
  out=$("$@" 2>&1 | grep -E "^# (tests|pass|fail)|^not ok" | tr '\n' ' ')
  echo "$name: $out"
  echo "$out" | grep -q "# fail 0" || fail=1
}
echo "== Batch 6 pagination"
run "chat messages + conversations (pure)" $N --import ./tests/mocks/chat/register.mjs --test tests/chatPagination.test.ts
run "chat message cache"                    $N --import ./tests/mocks/chat/register.mjs --test tests/chatCache.test.ts
run "calls + notifications lists (pure)"    $N --import ./tests/mocks/chat/register.mjs --test tests/pagedLists.test.ts
run "notifications store + unread badge"    $N --import ./tests/mocks/store/register.mjs --test tests/notificationsStore.test.mjs
run "requests: paging state (pure)"          $N --import ./tests/mocks/chat/register.mjs --test tests/requestPaging.test.ts
run "requests: status badge map (en/ur)"     $N --import ./tests/mocks/chat/register.mjs --test tests/requestStatusBadge.test.ts
run "requests: card layout / RTL guards"     node --test tests/requestCardLayout.test.mjs
echo "== Issue 9 global UX (button loading + typography)"
run "typography tokens (all roles, weights, en/ur)" $N --import ./tests/mocks/typography/register.mjs --test tests/typography.test.ts
run "press lock (duplicate-tap guard)"            $N --test tests/pressLock.test.ts
run "button loading call-site guards"             node --test tests/buttonLoadingGuards.test.mjs
exit $fail
