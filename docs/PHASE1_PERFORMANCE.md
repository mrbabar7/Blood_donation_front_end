# Phase 1 - foundation performance (startup / session / API / providers)

Scope: startup, session restore, API client, secure storage, global providers.
Nothing in auth, refresh, authorization, sockets, notifications, calls, i18n/RTL or
fonts was weakened or disabled.

## Changes
| File | Change | Why (evidence = what the code did before) |
|---|---|---|
| `src/services/sessionStorage.ts` | In-memory cache of the **access token only**; `getAccessTokenFresh()`, `warmSessionCache()` | The axios request interceptor awaited a Keystore read on **every** request. Refresh token is deliberately not cached (it rotates; a stale copy would revoke the session). Write/clear update the cache; a generation counter stops an older in-flight read from overwriting a newer value; failed reads are never cached. |
| `src/api/client.ts` | 401 handler reads the token with `getAccessTokenFresh()` | Keeps the "already renewed by another request?" decision based on what is really stored. |
| `src/context/AuthContext.tsx` | Boot reads (keep-flag, token, refresh, user) in parallel; skip re-saving an unchanged profile; skip the duplicate `/user/profile` call right after a successful `/auth/verify`; stable `signIn/signOut/updateUser` + memoized value | Boot did 1 + 3 sequential Keystore round trips before the first request, then re-wrote the same profile to the Keystore on every start. `/auth/verify` already returns `profilePicture` from the same User document, so the follow-up `/user/profile` (2 DB queries) repeated it. `SessionExpiryHost` has an effect on `signOut`, which changed identity on every provider render. |
| `app/_layout.tsx` | `warmSessionCache()` at import time | AuthProvider only mounts after fonts are ready; the token read now overlaps font loading. |
| `src/context/SocketContext.tsx` | Socket instance in its own context; `useSocket()` reads it | `useSocket()` consumers re-rendered on every call-state change (ringing, call focus ticks) because the socket lived in the same, unmemoized value. Also fixes consumers holding a closed socket after logout. |
| `src/context/NotificationsContext.tsx` | Single in-flight `refresh()`; account-epoch guard | Initial load, app-resume, pull-to-refresh and rollbacks could overlap; a list requested for account A could land after logout / account B. |
| `src/hooks/useTabCounts.ts` | One load at a time + one trailing re-run | Each tab switch / socket burst fired overlapping request pairs whose responses could arrive out of order. |
| `src/context/FeatureFlagContext.tsx`, `RoleContext.tsx` | Memoized values / stable `setRole`; Role load can no longer leave `loadingRole` stuck | Value objects were rebuilt on every provider render; a rejected AsyncStorage read would have held the splash forever. |

## Tests
Run everything: `bash tests/runPhase1.sh` (existing suites + token cache + real-React provider suites).
- `tests/sessionStorageCache.test.ts` - token cache against a mocked Keystore.
- `tests/phase1Providers.test.mjs` - runs the REAL `AuthContext`, `NotificationsContext`, `FeatureFlagContext`,
  `RoleContext`, `LanguageContext` and `useTabCounts` source under real React 19 (only network, storage, Redux and
  sibling contexts are mocked; see `tests/mocks/verify/hooks.mjs`). The same file run against the ORIGINAL source
  fails exactly the defects Phase 1 fixed, so the tests do discriminate.

## Measured vs expected
| Claim | Status |
|---|---|
| 10 token reads -> 1 Keystore read (mock) | **measured** (test) |
| Session restore, cold process: 6 Keystore reads + 2 writes + 2 requests -> 4 reads + 0 writes + 1 request | **measured** on mock Keystore/mock network (operation counts, not time) |
| Splash minimum 4300 ms -> 2580 ms | **arithmetic on a constant**, not a wall-clock measurement |
| Faster cold start / smoother interaction on a phone | **expected, unverified** - no device available |
| Fewer re-renders on call state changes | **expected from code**, not profiled |

## Measuring on a physical Android device (not possible from CI)
Full procedure: `docs/PHASE1_BENCHMARKING.md`. Short version:
1. Build a release/preview APK (`eas build -p android --profile preview`), not the dev client.
2. Cold start: `adb shell am force-stop <pkg>`, then `adb shell am start -W -n <pkg>/.MainActivity`
   (note `TotalTime`/`WaitTime`), 10 runs before and after, compare medians.
3. Log the JS timeline: timestamps at `app/_layout.tsx` import, fonts ready, `booting=false`,
   first route rendered. Network timings: watch API logs for `/auth/verify`.
4. Interaction: Android Studio Profiler or `adb shell dumpsys gfxinfo <pkg> framestats`
   while switching tabs; React DevTools Profiler (dev build) for re-render counts.

## Follow-up fixes (second pass)
| File | Change |
|---|---|
| `FeatureFlagContext.tsx`, `DonorRequestsContext.tsx` | `user._id` (never existed; the user object has `userId`) -> `user.userId`. Flags now re-fetch on login and bucket per user; the seeker-only filter for live status updates now works. Also avoids a redundant first-mount render. |
| `NotificationsContext.tsx` | Notifications that arrive over the socket during a list fetch are re-applied after it lands instead of being dropped. |
| `useTabCounts.ts` | A failed refresh keeps the last known badge counts instead of resetting them to 0. |
| `LanguageContext.tsx` | A rejected storage read can no longer leave `loadingLanguage` stuck. |
| `AnimatedSplash.tsx` | Same animation, 0.6x duration (`SPLASH_SPEED`): ~1.7 s faster cold start. Set it to 1 to restore the original 4.3 s. |

## Deliberately NOT changed
- Font loading (`useAppFonts`): the 4 s fallback timeout and all 8 weights are kept; a shorter timeout or lazy weights would risk text rendering in the wrong font on slow devices. Needs on-device measurement first.
- `metro.config.js` / inline requires: cannot be validated without a device build, and push/call modules rely on import-time side effects.
- Call callbacks in `SocketContext` and the large `requests.tsx` list: rewriting them touches live calling and request actions; do these with device profiling.

## Verification pass (before Phase 2)
- Full diff of every modified file re-read against the original; real-React tests added (`tests/phase1Providers.test.mjs`).
- **Defect found and fixed in a Phase 1 change:** a notification delivered over the socket during a list fetch is re-applied
  afterwards, but `notificationReceived` ignores `readIds`, so one the user had already opened would reappear unread (badge +1).
  Now re-applied with its read state (regression test included, verified to fail without the fix).
- Not executable here (needs the app's native dependencies): `SocketContext` (socket split), the axios interceptor / 401 refresh
  in `api/client.ts`, `AnimatedSplash`, and anything on a device. Those were verified by code review and type diagnostics only.
- `app/` screens and `src/components` were not modified, apart from `AnimatedSplash.tsx` (timing constants only).
