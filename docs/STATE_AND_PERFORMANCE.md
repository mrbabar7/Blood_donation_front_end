# State architecture & nearby-donor pagination

## What was found (by reading the code - NOT yet by on-device profiling)
| Area | Finding | Action |
|---|---|---|
| `NotificationsContext` | One context value (list + count + actions) re-created on every change. Tab bar, header, drawer, design kit (badge only) and chat / requests / emergency screens (actions only) all re-rendered on every incoming notification. | Moved to Redux slice; badge components use `useUnreadCount()`, action-only screens use `useNotificationActions()` (stable callbacks, never re-render). `useNotifications()` kept for `alerts.tsx`. |
| Chat messages / typing / presence | Screen-local state in `chat/[requestId].tsx`, `chats.tsx`; socket events are consumed by the screen that shows them. There is no global fan-out to remove. | **Not migrated.** Moving a 79 KB screen's state into Redux without a Profiler trace showing a problem would be risk without evidence. Revisit if a trace shows chat re-renders. |
| Theme / language / auth / profile | Low-frequency. | Left in Context. |
| Nearby donors | `/seeker/search` loads up to 500 candidates, sorts in Node, returns everything; screen kept it all in `useState`. | New cursor-paginated endpoint + Redux slice (below). Legacy endpoint untouched (still used by guided search). |
| Hermes | Expo SDK 54 / RN 0.81 -> Hermes is the default engine; `app.json` has no `jsEngine` override. | Nothing to change. Confirm in a release build: `global.HermesInternal` is defined. |
| Logging | Frontend has no `console.log`. Backend legacy search printed the raw query (user + blocked ids) on every call. | Gated behind `NODE_ENV !== "production"`. |

## Backend: `GET /seeker/nearby-donors`
Params: `userLat,userLng, bloodType (csv), province, district, availableOnly, maxDistanceKm, geoProvince, geoDistrict, limit (default 25, max 50), cursor`.
Response: `{ success, donors[], pagination: { limit, count, hasMore, nextCursor } }`.

* `Donor.geo` - GeoJSON `Point` derived from `location` in a `pre("save")` hook (clients cannot set it) + `2dsphere` index. Existing donors are backfilled automatically on server start (`utils/donorGeo.js`, idempotent; disable with `DONOR_GEO_BACKFILL=off`, or run `npm run backfill:donor-geo`).
* Order = (1) donors with GPS by distance via `$geoNear` (index-assisted, `$skip/$limit` stream), then (2) donors without GPS matched by the reverse-geocoded province/district, online first. Same visibility rules as the legacy endpoint (blocked, suspended, hidden, "nearby only" = 15 km).
* `hasMore` is computed by fetching `limit + 1` (no count query). The cursor is opaque, offset-based (capped at 1000) and bound to a fingerprint of the query: a cursor replayed against different filters/location is rejected with `INVALID_CURSOR`.
* Rows use an allow-list: no raw donor GPS, e-mail, or phone (phone only after acceptance). The legacy endpoint returns the whole document.
* Deploy the backend **before** shipping the app build that calls it.

## Frontend: `src/store`
* `donorSearchSlice` - filters (draft + active), items, cursor, status, page status. Thunks: `openDonorSearch`, `loadMoreDonors`, `retryNextPage`.
  * Stale responses: each request id is stored when it starts; results apply only if it is still the active id. Superseded requests are also aborted (AbortController).
  * One request at a time (`condition` + abort on restart); pages go through `mergeUnique` (no duplicates).
  * Any change to filters/location/blood group -> `queryChanged` -> list and cursor reset, skeletons.
  * Chip taps: selection shows instantly, search runs 300 ms after the last tap; "Apply" and pull-to-refresh are immediate.
* Stale-while-revalidate (first page only, `donorSearchLogic.ts`): <=30 s fresh (no fetch), <=10 min stale (show cached, refresh silently), older ignored. In memory and persisted (AsyncStorage, max 3 queries, owner-checked, phone numbers stripped, cleared on sign-out). AsyncStorage over MMKV: one small JSON read per search; MMKV would add a native module that does not run in Expo Go with no measurable gain.
* Nothing non-serializable is stored in Redux or persisted (no sockets, timers, abort handles, loading flags).
* UI states: skeletons, footer (loading / retry / end-of-list), first-page error with Retry, empty state, location denied, location error (GPS off / 15 s timeout) with Retry.
* Rows: `DonorRow` is memoized; `renderItem` passes a `total` that stays constant while the list grows, so appending a page re-renders only new rows and the previous last row. FlatList tuned conservatively (`windowSize 7`, `initialNumToRender 8`). **FlashList was not adopted**: no benchmark shows FlatList is the bottleneck and it needs a native-compat check.

## Setup
```
cd Blood-frontend-optimized/salam/Allah_HU_Akbar
npm install            # adds @reduxjs/toolkit and react-redux, updates package-lock.json
```
Backend: `node --test tests/nearbyDonors.test.js`. Frontend logic: `node --experimental-strip-types --test tests/donorSearchLogic.test.ts`.

## Benchmark protocol (results to be filled from a real device)
Use a release build (`eas build --profile preview` or `npx expo run:android --variant release`) on a mid-range Android and an iPhone. Seed >= 200 donors near the test coordinates.

1. **Profiler** (React DevTools, dev build): record 20 incoming notifications while on Home. Expect badge components to commit once per notification and `SeekerDashboard`, chat and requests screens to **not** commit.
2. **Nearby pagination**: cold open -> first rows (ms), scroll to end x3 (page latency, dropped frames), change blood group 5x quickly (exactly one request after the last tap).
3. **Startup / transitions / bursts**: time-to-interactive, Home -> Chat -> Home, 50 socket events in 5 s.
4. **Rehydration**: kill app, reopen within 10 min -> cached first page appears, then revalidates; after sign-out the cache is gone.

| Metric | Before | After | Device |
|---|---|---|---|
| (to be measured) | | | |

## Verified here vs. not verified
Verified: backend + frontend pure logic unit tests (cursor, filter/pipeline building, dedupe, SWR windows); syntax of all touched files. **Not verified** (no MongoDB, `node_modules`, or device in this environment): live `$geoNear` queries/index build, `tsc` against the real dependency types, UI behaviour, and every performance number above.
