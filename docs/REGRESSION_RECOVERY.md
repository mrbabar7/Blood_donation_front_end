# Regression recovery: seeker Requests tab (notified request not visible / no actions)

## Evidence base
- The original pre-optimization project and any frontend git history were NOT available. Only the two optimized zips were.
  The backend `.git` HEAD (2026-10-05) predates the donation lifecycle itself, so it is not a usable "before" baseline.
- Backup of the optimized state before this change: the uploaded `Blood-frontend-optimized.zip` / `Blood_backend-optimized.zip`.
- No MongoDB, device or emulator: the failure could NOT be reproduced end to end.

## What was traced (by reading code)
Request creation (`sendBloodRequest.js`, status `pending`) -> `GET /seeker/my-requests` (all ACTIVE statuses always returned,
only closed history is paged) -> `seekerApi.myRequests` -> `app/(tabs)/requests.tsx` `load()` -> grouping
(`isAcceptedFamily` / `pending`) -> `renderDirect` buttons (Message / Lock / Release / Agree / Not yet / Mark Complete / Report /
Cancel / Re-notify). Status sets match between backend `constants.js` and app `requestLifecycle.ts`; all lifecycle routes exist.
No lost statuses, filters, callbacks or paging merge defect was found.

## Confirmed defect (fixed)
`src/api/client.ts` invalidated shared list responses only when a mutation was SENT. A list refresh that started while the
"notify donor" POST was still in flight (slow mobile network) could read the old state; that answer stayed valid for the new
data version, so the Requests tab kept showing the list without the new request until the 10 s focus interval passed.
Fix: also invalidate when the mutation completes (success or error). Files: `src/api/client.ts` (response interceptor),
test `tests/requestSharing.test.ts` (2 tests). This explains a request that is missing right after notifying; it is a
timing defect, so it cannot explain a request that stays missing permanently. If that still happens, collect the evidence below.

## Not changed
No backend change, no pagination change, no business rule change (expiry 12 h, reminders 6 h, lock/release, one active donation,
re-notify, agreement gate, restrictions were left exactly as they are).

## If the request is still missing on the device
1. Is the backend you call the one from this zip? `GET <API>/seeker/my-requests/counts` must exist (404 = an older deployment).
2. In Metro / `adb logcat` note the response of `GET /seeker/my-requests?historyLimit=30` right after notifying:
   is the new request in `requests`? If yes the bug is in the app, if no it is in the server or database.
3. Check the document in MongoDB: `db.donationrequests.find({seekerId: ObjectId("<seeker user id>")}).sort({createdAt:-1}).limit(3)`.
4. Confirm the role shown is Seeker (the tab loads the donor list in donor role).
Send me those results and I will fix the exact cause.

## Status of each specification section (A-G)
"Tested" = covered by passing automated tests that run the REAL project code (backend lifecycle service against in-memory
stand-ins for MongoDB; app modules). Nothing below was run against a real MongoDB, a physical phone or the real UI.

| Section | Result | Evidence |
|---|---|---|
| A Expiry / re-notify | Preserved, tested | backend `donationLifecycle.test.js`: 12 h exact, idempotent sweeps, two workers, late accept refused, re-notify after expiry; server stamps times (`sendBloodRequest.js` `stampRequest()`); partial index on `expiresAt`; worker started from `server.js`. Real worker + Mongo: UNVERIFIED |
| B Message / Lock / Release | Preserved, tested | backend lock single-winner, release record + notify, accepted requests coexist; app `phase3Requests.test.mjs` action gating. Chat opens right request: UNVERIFIED on device |
| C Re-notify released donors | Preserved, tested | backend tests for count rules, exclusions, 12 h window, bulk once, double tap, unavailable donors. Dialog UI: UNVERIFIED |
| D One active donation | Preserved, tested | backend concurrent start (one winner, 25-seeker stress), On Hold, restore, completion cooldown + permanent auto-release, stale mutex heals. Real DB atomicity: UNVERIFIED |
| E Started / agreement | Preserved, tested | backend Not yet / agree / gating; app tests: Mark Complete only after agreement, donor "I have donated" only after agreement |
| F Inability / allegation / reminders / restrictions | Preserved, tested | backend tests for donor_unable (no allegation), report + restriction, 6 h reminders (no duplicates, stop on completion/cancel), seeker block lifted on completion. Restriction durations come from existing configuration; no value was changed or invented |
| G Requests tab / statuses / notifications | Partly tested | app tests: every status in exactly one group, badges + labels in en/ur, key and placeholder parity en/ur, 21+ notification types parse for the right role, bad ids rejected, deep link lands on exact request/tab, stale id falls back to list. Visual RTL layout and real push delivery: UNVERIFIED |
| Pagination | Preserved, tested | backend `historyPaging` (cursor, no skips/duplicates, open requests never paged) and app `requestListState.test.ts` (merge keeps open rows, no duplicates, socket patch touches only its row) |

Cross-contract check done once by script: every notification `type` the backend emits is in the app's route map.

## Performance optimizations reverted
None. The one change (client.ts) adds a second cache invalidation; it costs at most one extra list fetch after a change.
No performance improvement is claimed.

## Follow-up changes (all pending items)
- `src/utils/requestListState.ts` (new): the cancelled-row filter, the history-page merge and the socket status patch, moved
  UNCHANGED out of `app/(tabs)/requests.tsx` so they could be tested with the real code. The screen now calls them
  (3 call sites). Behaviour is identical. Revert: restore `app/(tabs)/requests.tsx` from the original zip and delete the helper.
- `tests/requestListState.test.ts` (7 tests) and `tests/phase3Requests.test.mjs` (17 tests) are part of `bash tests/runPhase2.sh`.
- "Message" opens `/chat/[requestId]` with `r._id` of that exact card (seeker card and donor card): verified by reading, no test.
- Type check: `tsc` (global TypeScript 6.0.3) was run over every file changed in this recovery with the project's dependencies
  MISSING: 0 syntax errors; the remaining errors come from the missing React/Expo type packages and none are on changed lines.
  A real `npx tsc --noEmit` and ESLint still have to be run on your machine after `npm install`.

## How to finish the verification I could not do (run in this order)
1. Backend zip, staging only: `API=... SEEKER_TOKEN=... DONOR_TOKEN=... DONOR_ID=... BLOOD_TYPE=O+ node scripts/e2e/seekerFlowSmoke.js`
   If every line is PASS the server side of "notify -> track -> accept -> lock -> release" works. If "new request is in
   GET /seeker/my-requests immediately" FAILS, the problem is on the server or an old deployment; send me the output.
2. If it passes but the phone still shows nothing: run `node scripts/diagnoseSeekerRequests.js` for that seeker and compare.
3. If both are fine, the defect is in the app build/UI: run `docs/MANUAL_ANDROID_REGRESSION.md` and send me the first failing step.
