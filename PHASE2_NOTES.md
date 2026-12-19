# Phase 2 - screens, lists and data flow

Run the checks: `bash tests/runPhase2.sh` (includes the Phase 1 suite). Backend: `node --test tests/phase2Endpoints.test.js`.

## Confirmed problems and the fix for each
| # | Problem (where) | Fix |
|---|---|---|
| 1 | Seeker badge / Home stats / side drawer downloaded the whole populated request history only to count it, on every tab switch and socket event (`getMyRequests` has no limit) | New light `GET /seeker/my-requests/counts` + `seekerApi.myRequestCounts` (falls back to the list on an older server) |
| 2 | Donor Home fetched up to 300 completed requests to show 2 | optional `limit` on `GET /donors/my-requests`, Home sends `limit: 2` (older servers ignore it) |
| 3 | Same list requested 2-4x at once (tab badge + dashboard + Requests tab + drawer) | `api/requestSharing.ts`: in-flight/1 s sharing, invalidated by any mutation, request socket event, reconnect, account change; pull-to-refresh and Retry bypass it |
| 4 | Donor Home: status -> pending -> completed in sequence; no overlap or stale guard; reload on every focus | status + both lists in parallel (after the first load), `useFocusRefresh` (single-flight, focus skip only when nothing changed) |
| 5 | Requests tab: reservations then requests in sequence | parallel, each failing independently |
| 6 | Requests tab socket handlers kept the FIRST render's `load` (wrong role's endpoint after a role switch); each event reloaded immediately | handlers call the current scheduler; bursts become one load; responses from a previous role are dropped |
| 7 | Requests tab: `Empty`, `Skel`, `DonorRequestCardSkeleton` declared inside the screen = remount (and shimmer restart) on every render | moved to module level (`React.memo`) |
| 8 | Requests tab: 1 Hz state tick re-rendered the whole 1,600-line screen during a reminder countdown | tick lives inside `ReminderButton` only |
| 9 | Requests tab: every history card rendered | first 15 + "Show more" (a deep-linked card is always included) |
| 10 | Seeker Home: regions fetched into state nothing reads; spinner not in `finally`; socket refresh uncoalesced | removed; `allSettled` + `finally`; coalesced |
| 11 | Donor search waited for the AsyncStorage read before the network request | request starts at once; cancelled again if the cached page is still fresh (<30 s) |
| 12 | `/regions` fetched separately by 7 screens; Profile fetched it for users who never see the form | 10-minute shared cache; Profile asks only when the registration form is shown |
| 13 | Avatars downloaded full-size photos for 32-80 px circles | Cloudinary URLs get a size bucket + `q_auto,f_auto`; falls back to the original URL once if the resized one fails |

## Measured (Node, real source, simulated 150 ms storage / 100-400 ms network)
- first search, no cache: request starts at 152 ms -> 1 ms; rows at 253 ms -> 151 ms
- stale cache: request starts at 152 ms -> 0 ms; final rows at 553 ms -> 401 ms
- seeker counts payload (synthetic documents): 100 requests ~49.8 KB -> 81 bytes
- deriving the Requests-tab lists for 1,000 requests: 0.08 ms per render (so no memoization was added)

## Not measured (expected benefit only)
Device frame rates, real-network timings, avatar byte savings on real Cloudinary images, JS-thread cost of the removed 1 Hz re-render.

## Phase 3 candidates
Paginate `GET /seeker/my-requests` on the server and convert the Requests tab to a `SectionList`; a real-device profile of Seeker Home; tests that render the Requests tab itself.

## Phase 3 (follow-up) - done
- Seeker history paging: Requests tab loads all OPEN requests + the 30 newest closed ones; "Show more" shows downloaded cards first, then fetches the next 30 from the server. A reload keeps the rows already on screen (up to 200). A notification deep link to an older closed request pages (max 5) until it is found. Older servers ignore the new parameters and return everything (treated as "no more").
- Chats and Calls tabs use `useFocusRefresh` (no reload on every quick tab hop; no duplicate mount + focus load; pull-to-refresh always fresh). The conversation list is shared by Chats tab / unread badge / message banner and invalidated by chat socket events and mutations.
- `useFocusRefresh` now waits for a load already running under the same data version instead of queueing a duplicate (`ensure()` for mount-time loads).

## Still open (needs a device / real database)
Render-level tests of the Requests tab, English/Urdu RTL walkthrough, slow-network walkthrough, real-device profiling, a real MongoDB check of the new queries (index use on `{ seekerId, createdAt }` for very large histories), `SectionList` conversion.
