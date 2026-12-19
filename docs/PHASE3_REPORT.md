# Phase 3 - regression validation and profiling report

Environment: sandbox with Node 22, **no network, no node_modules, no Android device/emulator, no MongoDB**.
Everything below states what was actually executed. Anything else is marked UNVERIFIED.

## 1. Confirmed root causes
No new performance root cause could be confirmed: no device profile, release build or backend trace was available.
Code audit found **no confirmed correctness defect**, so Phase 3 changed only the image-fallback gap below (follow-up).

Audit results (static review + greps, not profiling):
- Timers: every `setInterval` has a matching clear (GlobalCallHost, donor-profile, shared-location, call screen, requests).
  Remaining `setTimeout`s without clear are `Promise.race` location timeouts (SeekerDashboard, edit-profile, profile), a 0 ms
  navigation hop (NotificationRouter) and a 100 ms scroll (help-center, optional-chained). Benign.
- Socket listeners: `on`/`off` counts balance in every screen/context (chat, calls, call-history, chats, requests, dashboards,
  tab counts, notifications, banner). `SocketContext` creates one socket and calls `disconnect()` on teardown/logout.
- Stale responses / loading recovery / token cache: covered by the Phase 1-2 tests below (all passing).
- Images (gap, low severity, NOT changed): avatars, heroes and hero-detail have `onError` fallbacks. Chat image messages
  (`app/chat/[requestId].tsx`) and directory card photos (`app/directory/[type].tsx`) have none, so a dead URL shows an empty
  area. No evidence of repeated failed requests was gathered. Fix only if you want it (see section 5).

## 2. Changes across phases
See `docs/PHASE1_PERFORMANCE.md`, `PHASE2_NOTES.md` and backend `PHASE2_NOTES.md` (file-by-file tables). Phase 3 adds only this report.

## 3. Performance comparison
No baseline-versus-final device numbers exist. Earlier phases recorded only mock-based measurements (operation counts and
simulated-latency timings in Node). Do not read those as phone timings. Device measurement steps: `docs/PHASE1_BENCHMARKING.md`.

## 4. Validation actually executed
Frontend (`node --experimental-strip-types`):
- Standalone .ts suites: availabilityText 7, callNotificationLogic 11, coalescer 6, donorSearchLogic 10, focusPolicy 6,
  iceServers 4, imageUrl 3, requestActionLock 7, requestLifecycle 18, requestSharing 12 - all pass.
- `bash tests/runPhase2.sh` (includes Phase 1): donor search store 6/6, useFocusRefresh under real React 10/10,
  providers 16 pass + 2 skipped (Role tests), session token cache suite passes via the runner's mock resolver.
- Role tests run with `VERIFY_REAL=RoleContext`: both pass. In that mode "TabCounts: role switch" fails by harness design
  (it needs the mocked RoleContext); it passes in the default run.
- `tests/sessionStorageCache.test.ts` run standalone fails (missing `expo-secure-store`); use the runner script.
Backend (`node --test`): apnsVoip 6, callAuth 9, callState 18, clusterReady 11, directoryValidation 20, donationLifecycle 49,
donorAvailability 12, emailTemplates 7, historyPaging 7, nearbyDonors 15, phase2Endpoints 4, sessionLogic 10,
sessionService 10, ttlCache 4 = 182 pass, 0 fail. `ourHeroes.test.js` could not run (mongoose not installed).

NOT executed: `tsc`, ESLint, `expo export`/EAS build, any device or emulator run, real MongoDB queries, push, calls, real sockets.

## 5. Remaining limitations
- All device behaviour is UNVERIFIED: startup time, frame rate, navigation, memory growth, slow/interrupted network,
  background/foreground, push navigation, calls, chat image upload, RTL layout.
- Backend latency not attributable without server logs/traces (add request timing logs, then compare with client timings).
- Index use for `{ seekerId, createdAt }` on large histories needs a real database `explain()`.
- Optional image fallback: in the chat image bubble and directory card, add `onError` -> state flag -> placeholder, as in `app/heroes.tsx`.

## 6. Manual Android checklist (release/preview APK, `eas build -p android --profile preview`)
1. Cold start: force-stop, `adb shell am start -W -n <pkg>/.MainActivity`, 10 runs, note TotalTime median.
2. Login (Google, phone/OTP), kill app, reopen: session restores; logout then reopen: lands on guest/login.
3. Guest -> donor -> seeker role switch: tabs, badges and requests list match the active role.
4. Donor search: filters, pagination, quick tab hops (no duplicate loading), airplane mode then Retry.
5. Request flow: send, accept/reject, cancel, reserve/lock/release, donation status, reminder, rating, history "Show more".
6. Chat: text, image send/receive, read/delivery ticks, presence, a call; background the app and return.
7. Push: tap a notification from killed and background states; it opens the right screen.
8. Switch English/Urdu: RTL layout on Home, Requests, Chat, Profile.
9. Throttle network (Developer options / proxy): spinners always stop, pull-to-refresh recovers.
10. `adb shell dumpsys gfxinfo <pkg> framestats` while switching tabs; compare with the previous APK.

## 7. Rollback
Each phase change is listed per file in the Phase 1/2 notes. To revert one: restore that file from the original zip, then run
`bash tests/runPhase2.sh`. Revert paired files together (e.g. `requestSharing.ts` with its callers; `GET /seeker/my-requests/counts`
has a client fallback so frontend-first revert is safe). Phase 3 itself changed no code.

## Follow-up: image fallbacks (code change)
- New `src/components/FallbackImage.tsx`: shows a placeholder after one load error (no repeated retries) and resets when the URL changes.
- Used in `app/chat/[requestId].tsx` (message image + full-screen viewer) and `app/directory/[type].tsx` (card photo -> existing striped placeholder).
- Revert: restore those two files from the original zip and delete `FallbackImage.tsx`.
- Verified: `bash tests/runPhase2.sh` still passes. NOT verified: `tsc` or rendering on a device (no toolchain here), so check a broken chat image and a broken directory photo on a build.
