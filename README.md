# Blood Donation — Hybrid App (Phase 1)

This is Phase 1 of the redesigned Expo/React Native app, built directly against your
**existing, working backend** (no backend changes needed for anything in this phase).

## What's in this phase (matches the PDF/TODO screens)

| PDF Screen | File | Status |
|---|---|---|
| 04 Splash | `app/index.tsx` | ✅ Gradient mesh + pulsing logo |
| 05 Onboarding | `app/onboarding.tsx` | ✅ 3-slide carousel |
| 06/07 Login + OTP | `app/login.tsx`, `app/otp.tsx` | ✅ Real signup/login/verify wired to `/auth/*` |
| 08 Choose Your Path | `app/role-select.tsx` | ✅ Persisted locally, switchable in Profile |
| 30 Guest Home | `app/guest-home.tsx` | ✅ Browse-before-signup landing |
| 09 Donor Dashboard | `src/screens/DonorDashboard.tsx` | ✅ Live status + incoming requests, accept/reject wired |
| 11 Seeker Dashboard | `src/screens/SeekerDashboard.tsx` | ✅ Live nearby-donor search, filters, "Notify" wired |
| 26 Navigation | `app/(tabs)/_layout.tsx` | ✅ Bottom tabs + center droplet FAB |
| 20/23 Notifications | `app/(tabs)/alerts.tsx` | ✅ Wired to `/donors/notifications/get-all` |
| 19 Profile & Settings | `app/(tabs)/profile.tsx` | ✅ Donor registration form + role switch + logout |

Design tokens in `src/theme/tokens.ts` implement the palette from the PDF exactly:
**Teal** primary, **Indigo** secondary, **Coral** for urgency/blood only, **Amber** for attention —
plus a matching dark theme (adaptive dark mode, PDF screen 10).

## Phase 2 — added on top of Phase 1

| PDF Screen | File | Status |
|---|---|---|
| 15 My Requests (Seeker) | `app/(tabs)/requests.tsx` | ✅ One card per notified donor with the server's canonical status. Accepted: Message / Lock / Release. After Donation Started: Yes, Agree + Message. "Re-notify Released Donors (N)" when eligible. Exact "Expires on: …" deadline (no countdown) |
| 16 Incoming Requests (Donor) | `app/(tabs)/requests.tsx` (donor branch) + `DonorDashboard.tsx` | ✅ Waiting / In progress / History. Donation Started (when Locked by Seeker), I have donated blood (only after the seeker agreed), I can't donate at this time |

Note: the PDF's Post a Request screen only shows blood group / hospital / units / urgency.
The backend's `DonationRequest` model requires knowing *who* is asking and *where*, so this
form also collects the seeker's name/phone/address — framed as "shown only to donors who
accept" and reused as their saved address, rather than a silent scope cut.

## Phase 3 — added on top of Phase 1 + 2

Your backend already had full models + CRUD + public discovery routes for all 4
directories and organization self-registration — this phase is almost entirely
frontend, wired to endpoints that already existed and worked.

| PDF Screen | File | Status |
|---|---|---|
| 18-21 Blood Bank / Hospital / Ambulance / NGO directories | `app/directory/[type].tsx` | ✅ One shared list+search+expand component, real data from `/forms/{type}` |
| 26 Navigation (directory access) | `app/directories.tsx` | ✅ Hub screen linking to all 4, reachable from both dashboards + Profile |
| 43 Register Your Organization | `app/register-organization.tsx` | ✅ Type selector + full form, posts to the matching `/forms/*-register` route |
| Call / WhatsApp / Directions | built into each directory card | ✅ `Linking` to tel:, wa.me, and Google Maps |

**Known simplification:** the PDF shows a "Verified" badge and live per-blood-group stock
(screen 29) on every listing. Your backend's `Hospital`/`BloodBank`/`Ambulance`/`NGO`
models don't have an `isVerified` or stock field yet, so this phase shows only real data
— no fabricated verified badges or stock numbers. Add those two fields to the 4 models
whenever you're ready and I'll wire screen 29's photo gallery + live stock pills next.

## Phase 4 — in-app chat & calling

| PDF Screen | File | Status |
|---|---|---|
| 27 Chat with Your Match | `app/chat/[requestId].tsx` | ✅ Real-time text chat over Socket.IO, unlocks once a request is `accepted` |
| 2030 Live location sharing | same file, 📎 button | ✅ Real device GPS via `expo-location`, shared as a message |
| 28 In-App Calling | `app/call/[requestId].tsx` | ⚠️ Real UI + real ring/answer/end **signaling** over Socket.IO — see limitation below |
| Global incoming-call handling | `src/context/SocketContext.tsx` | ✅ Connects on login, shows Accept/Decline for incoming calls app-wide |

**Important limitation — please read before assuming calling "just works":**
Actual audio/video requires a WebRTC media layer (`react-native-webrtc` + a TURN server for
NAT traversal). That's a native module — it **cannot run in Expo Go** and needs a custom
dev client (`eas build --profile development`). Building it fully would also mean standing
up TURN infrastructure I can't provision from here. So this phase ships:
- A completely real signaling layer (`call:invite` / `call:offer` / `call:answer` /
  `call:ice-candidate` / `call:end`) relayed through your existing `socketService.js`
- A real, polished call screen UI (ambient gradient, pulsing avatar, mute/end/camera buttons, live timer)
- Real ring → Accept/Decline → navigate-to-call-screen flow, app-wide

What's *not* real yet: the two phones don't actually hear each other. Wiring in
`react-native-webrtc` on top of this signaling is a well-defined next step whenever you're
ready to move off Expo Go to a custom dev client — say the word and I'll do that integration
next, flagging clearly that it'll require an EAS build to test (not Expo Go).

## Phase 5 — recognition (donor card, leaderboard, heroes)

| PDF Screen | File | Status |
|---|---|---|
| 32 Shareable Donor ID | `app/donor-card.tsx` | ✅ Real QR (donor's actual ID), native Share sheet |
| 37 Our Heroes | `app/heroes.tsx`, `app/hero-detail.tsx` | ✅ Admin-managed directory (`/our-heroes`): searchable list + detail with contact. The old rank/leaderboard/nomination screens were removed. |

Entry points added: 3 quick-access tiles on the Donor Dashboard, plus rows in Profile.

**Known simplification:** the PDF frames the leaderboard as "This Month's Lifesavers", but
the `Donor` schema only tracks a cumulative `livesSaved` total — there's no per-donation
timestamp to reset a ranking monthly. This phase ranks all-time instead of fabricating a
monthly reset the data can't actually support. Add a dated donation-history log
server-side (see the backend note) if you want a true monthly leaderboard later.

## Phase 6 — reviews, static pages, real stats, what's-new popup

| PDF Screen | File | Status |
|---|---|---|
| 30b Reviews & Ratings | `app/reviews.tsx` | ✅ Real submit + list, wired to new `/reviews` endpoint |
| 38 About Us | `app/about.tsx` | ✅ Real platform stats from new `/stats` endpoint (no fabricated numbers) |
| 39 Contact Us | `app/contact.tsx` | ✅ Wired to your **existing** `/auth/contact` route (it already had an email handler — this phase just built the screen) |
| 40 Our Team | `app/team.tsx` | ⚠️ Static roster with placeholder names — replace with your real team |
| 41 Terms & Conditions | `app/legal/terms.tsx` | ⚠️ Placeholder legal text — have a lawyer review before launch |
| 42 Privacy Policy | `app/legal/privacy.tsx` | ⚠️ Placeholder legal text — have a lawyer review before launch |
| 44 Announcing New Features | `src/components/WhatsNewModal.tsx` | ✅ Shows once per version (bump `CURRENT_VERSION`), mounted at the tabs root, dismissible |

Entry points: guest-home now has the full footer (About/Contact/Team/Terms/Privacy) matching
the PDF's "after scrolling" panel, plus a Reviews teaser card; Profile has rows for all of these too.

## Phase 7 — the final two: advanced filters/guided search, live ambulance tracking

| PDF Screen | File | Status |
|---|---|---|
| 26 Smarter, Faster Filtering | `src/components/FilterSheet.tsx` (in Seeker Dashboard) | ⚠️ Multi-select blood group + availability toggle — see limitation below |
| 26B Province → City → Blood Group | `app/guided-search.tsx` | ✅ Full cascading flow, real results from `/seeker/search` |
| 34 Track an Ambulance | `app/track-ambulance/[id].tsx` | ✅ Real live map, real-time via Socket.IO — see limitation below |
| (new) Ambulance "Go Live" | `app/manage-ambulance/[id].tsx` | ✅ Real GPS broadcast via `expo-location`'s `watchPositionAsync` |

**Two honest limitations, flagged rather than papered over:**

1. **No distance slider.** The PDF shows a continuous "up to 8km" slider. The `Donor`
   model has no lat/lng — only district/province text — so there's nothing to compute a
   real distance from. Building a slider that doesn't actually filter anything would be
   worse than not having it. Add `location: { lat, lng }` to the Donor schema (captured
   at registration via `expo-location`) and I'll wire real distance filtering + sorting
   next.
2. **Ambulance tracking needs someone to "go live".** There's no separate driver app —
   the `/manage-ambulance/[id]` screen lets whoever *registered* that ambulance broadcast
   their real phone GPS while riding along. If nobody's gone live, `track-ambulance`
   honestly shows "not currently sharing location" rather than a fake pin.

## Every screen from the PDF is now accounted for

Landing page + all 44 app screens: built, wired to real endpoints (existing or newly
added, all clearly logged in this README and the backend's `PHASE1_NOTES.md`), with every
simplification or limitation flagged inline rather than silently faked. Two categories of
follow-up remain, both intentional and both already noted above/earlier in this file:
placeholder content that needs your real input (Terms, Privacy, Team roster), and features
that need a data model change to be fully real (distance search, monthly leaderboard,
photo/live-stock directories). Nothing is a dead end — each has a concrete next step.

## Phase 8 — closing the six flagged gaps for real

Every limitation flagged in Phases 1–7 got revisited. Five are now genuinely fixed;
one has a hard external constraint that no amount of code changes here.

| Gap from earlier phases | Status now |
|---|---|
| No real distance filtering (Donor had no lat/lng) | ✅ **Fixed.** Donor registration (`app/(tabs)/profile.tsx`) now captures real GPS via `expo-location`. `seekerSearchDonor.js` does real haversine distance calculation, filtering, and sorting when a seeker enables it. `FilterSheet.tsx` has a real working distance slider — donors without a saved location are excluded from distance results, not faked as "0km". |
| Directory "Verified" badges & live stock were fabricated/absent | ✅ **Mostly fixed.** All 4 org models got a real `isVerified` field and `BloodBank` got a real `stock` field. `app/manage-stock/[id].tsx` lets a bank's own registrant set live per-blood-group stock (uses your *existing* `PUT /forms/update-bloodbank/:id` — no new route needed). Directory cards show real verified pills and real stock pills. **Remaining honest gap:** nothing can flip `isVerified` to true yet except a direct database edit — there's still no admin panel. That's a deliberate scope line, not an oversight: building real admin auth/tooling is a separate project. |
| Leaderboard was all-time only, mislabeled "This Month's" | ✅ **Fixed.** New `DonationLog` model logs one row per completed donation. `getLeaderboard.js` now aggregates a real current-month ranking, falling back to all-time only when a filter has zero donations logged this month (rather than showing an empty screen). |
| Calling had signaling only, no real audio | ✅ **Fixed in code**, ⚠️ **needs one infrastructure step from you to actually ring.** `app/call/[requestId].tsx` now does full real WebRTC: `getUserMedia`, `RTCPeerConnection`, real offer/answer/ICE exchange over your existing Socket.IO signaling. Two things this genuinely cannot ship without: **(1)** it's a native module — it will not run in Expo Go, you need a custom dev client (`npx expo prebuild && eas build --profile development`); **(2)** it currently only has a free public STUN server configured, which fails on a meaningful share of real mobile-data connections (carrier-grade NAT) — add a TURN server's credentials to the `ICE_SERVERS` array in that file for reliable production calling. Both are documented inline in the file itself. |
| Team roster / Terms / Privacy were placeholder text | ⚠️ **Unchanged, and can't be "fixed" by me.** These need your actual team's names and a lawyer's actual review — no code change substitutes for real content here. |
| Directory photo galleries (PDF screen 29) | Not started this phase — same fields (`photos: [String]`) noted as the fix in Phase 3, still pending if you want it next. |

**The one true remaining blocker is the EAS build step for calling** — everything else
in this list that could be fixed with code has been. If you want, I can also add a
minimal way to set `isVerified` (e.g. a hardcoded admin email allowlist checked in
`updateBank`/`updateHospital`/etc.) so you have *some* path to a real verified badge
without building a full admin panel — say the word.

## Phase 9 — performance & responsiveness pass

- **List virtualization**: the three screens with genuinely unbounded lists (directory
  browsing, donor search results, notifications) were converted from
  `ScrollView + .map()` to `FlatList` — `ScrollView` renders every row up front no
  matter how many there are; `FlatList` only renders what's near the viewport and
  recycles rows as you scroll. This is the difference that actually matters once a
  directory or a distance search has hundreds of results instead of 5.
- Extracted list rows into `React.memo`-wrapped components (`EntryCard`, `DonorRow`)
  so tapping to expand one card doesn't re-render every other card in the list.
- Screens with small, explicitly-capped lists (leaderboard/heroes top 10–20) were left
  as `ScrollView` — virtualizing a 20-item list adds complexity without a real
  performance payoff.
- **Layout responsiveness**: the app was already built flex/percentage-first (no
  screen assumes a fixed device width), which is why it wasn't rewritten here — a
  sweep for large hardcoded pixel widths found none that would break on a small phone.
  Every input, card, and button already scales with the device via flexbox.

## Phase 10 — bug fix + UI issues you flagged

- **OTP bug (real, now fixed)**: the backend generates a 6-digit code
  (`controllers/authController/signUp.js`), but `app/otp.tsx` only had 5 input
  boxes — the last digit was literally impossible to enter. Fixed to 6, and the
  boxes are now flex-sized instead of fixed-width so they never overflow on
  narrow screens.
- **Top header — was genuinely missing.** The tab navigator had
  `headerShown: false` with nothing built to replace it, so there was no
  persistent top bar. Added `src/components/AppHeader.tsx` (brand mark, a real
  unread-notification badge pulled from `/donors/notifications/get-all`, tap-
  through to Profile) and wired it into Home, Requests, and Alerts. Profile keeps
  its own gradient identity header instead, matching the PDF.
- **Bottom tab bar — icons were raw emoji.** Replaced with `@expo/vector-icons`
  (ships with Expo, no new native dependency) and added an active-tab background
  pill so the selected tab is clearer than just a dimmed icon.

## Setup

```bash
npm install
```

Point the app at your backend — either edit `app.json` → `expo.extra.apiUrl`, or run with:

```bash
EXPO_PUBLIC_API_URL=https://your-backend-domain.com npx expo start
```

- Physical device: use your computer's LAN IP, e.g. `http://192.168.1.10:5000`
- Android emulator: `http://10.0.2.2:5000`
- iOS simulator / web: `http://localhost:5000`

Then scan the QR code with Expo Go, or press `a` / `i` / `w`.

## Notes on the backend wiring

Every API call in `src/api/*.ts` is mapped 1:1 to a route that already exists in your
`routes/*.js` files (verified against your uploaded backend, not guessed). No backend
changes are required to run this phase.

## Phase 11 — renamed to "Blood Donation"

Renamed the product from "Rah-e-Hayat" throughout — app.json, package.json, and
every screen that displayed the name — using a single shared constant
(`src/constants/brand.ts`) instead of hardcoded strings scattered across
screens, so any future rename is a one-line change. Verified with a repo-wide
grep that zero references to the old name remain in any `.ts`/`.tsx`/`.json`
file. The backend and admin dashboard were renamed the same way, using their
own matching constants (`email-sender/brand.js`'s `APP_NAME`, and the admin
dashboard's `src/constants.ts`).

## Phase 12 — Google/Phone sign-in wired for real, and real province/city dropdowns

You asked directly whether everything actually works — chat, calling, Google/
phone sign-in — and to confirm the admin dashboard. Checked all of it rather
than assume. Two were genuine stubs, now fixed for real:

- **Google Sign-In**: was a `Alert.alert("Coming soon"...)` stub. Turns out
  your backend already had a **complete, working** Google OAuth flow
  (`routes/googleSignup.js` + `config/passport.js`, real passport-google-
  oauth20, already built for mobile deep-link redirects) — it just wasn't
  wired to any button. Fixed the mount path (was `/fuck` → now `/auth/google`)
  and wired `app/login.tsx` to actually open it via `expo-web-browser` and
  parse the redirect. Fully real end to end now.
- **Phone OTP sign-in**: was also a stub, and unlike Google, there was
  genuinely zero SMS infrastructure in the backend to wire up. Built it for
  real: a new `app/phone-login.tsx` screen, backed by a real Twilio Verify
  integration (`utils/smsService.js` + `phoneAuthController.js`). **Needs your
  own Twilio account** (`TWILIO_ACCOUNT_SID`/`TWILIO_AUTH_TOKEN`/
  `TWILIO_VERIFY_SERVICE_SID` in the backend's `.env`) to actually send SMS —
  without those, it fails with a clear "not configured" error instead of
  silently pretending to work.
- **Province/City fields**: were plain free-text `Input` fields in donor
  registration and Post a Request — genuinely not "professional," since
  free-typed text can typo-mismatch what search actually filters on. Built a
  real `src/components/Dropdown.tsx` (modal picker, since React Native has no
  native `<select>`) and wired it into both forms as a real cascading
  province → city selector, backed by the same live `/regions` data the
  guided-search screen already used.
- **Chat**: confirmed still real (Socket.IO, unlocks on accepted requests).
- **Calling**: confirmed still real WebRTC signaling + media, with its one
  unchanged hard requirement — needs a custom EAS dev-client build (won't run
  in Expo Go) and ideally a TURN server for reliable mobile-data calls.
- **Admin dashboard**: verified programmatically, not just by eye — every one
  of the 26 sidebar links resolves to a real registered page, zero fall
  through to the "not built yet" placeholder.

## Phase 13 — you asked me to check for stubs; found 5 more, fixed all fixable ones

Ran an actual grep-based audit for stub language across all three projects,
not just a visual check. Confirmed the mobile app, backend, and admin
dashboard's main flows were clean — but found the Profile screen's settings
menu had **5 fake buttons** that just showed `Alert.alert(row, "Ships in a
later phase.")` no matter which one you tapped. Fixed 4 for real, and gave the
5th an honest partial state instead of a fake toggle:

- **Help center** → real screen (`app/help-center.tsx`): searchable FAQ +
  genuinely working two-way chat with your admin team's Support Inbox. This
  closed a real gap — the backend already had a complete support-chat system
  built (from an earlier phase) with **no mobile screen ever wired to reach
  it**, so your admin Support Inbox would always have been empty in practice.
- **Edit profile** → real screen, real save, via the backend's existing
  `PUT /donors/update-profile` (which was already there, just never called
  from the app).
- **Notification preferences** → real toggle, saved via the same endpoint.
- **Privacy & data** → real toggle for public-search visibility, plus a real
  (functioning) account-deletion flow via the existing
  `DELETE /donors/delete-account`.
- **Language** → the one I couldn't honestly fully-fix: real preference
  storage (saves and persists your choice), but the screen says outright that
  actual UI translation isn't wired up yet — full Urdu translation needs a
  proper i18n system (translation files, RTL layout) that's a separate,
  larger build. A toggle that looked complete but silently changed nothing
  would have been worse than telling you plainly.

## Phase 14 — real translation system + CMS-wired static pages

You asked specifically about the translation system after Phase 13 admitted it
was preference-only. Built it for real this time, plus closed a second gap
found during the same scan:

- **Real i18n system**: `src/i18n/translations.ts` (genuine English/Urdu
  dictionary) + `src/context/LanguageContext.tsx` (live `t()` function, real
  RTL switching via `I18nManager`, persisted choice). Wired into the app root
  and actually applied — not just built and left unused — across the tab bar,
  splash screen, all 3 onboarding slides, guest home, and the login screen.
  Switching in Profile → Language changes these screens immediately.
  **Coverage note, stated plainly**: this is genuine, working infrastructure
  applied to the highest-traffic screens — it is not every string in all 38
  screens. Extending coverage is mechanical: add a key to `translations.ts`,
  call `t("key")` in that screen, same pattern used everywhere above.
- **About/Team/Terms/Privacy — found hardcoded, wired to the real CMS**: your
  admin dashboard has a full Content (CMS) editor (built earlier), but these 4
  mobile screens were still showing bundled static text that could never
  change without a code update. Now they fetch `GET /pages/:slug` and show
  whatever's actually published — with the old bundled text kept only as a
  fallback (clearly marked "placeholder") for before anything's been
  published. Publish real content in the admin dashboard and it appears in
  the app with no app update needed.

## Calls tab — real-time call history & direct redial

Changed files: `app/(tabs)/calls.tsx`, `src/api/call.ts`,
`src/i18n/translations.ts` (English + Urdu) — nothing else.

- **Live updates**: the tab listens for the new `call:history:update` socket
  event and merges each row in by id (newest `updatedAt` wins), so incoming,
  outgoing and missed calls appear instantly with no pull-to-refresh. It also
  re-syncs after a socket reconnect, and a call that is ringing right now shows
  "Ringing…" (only while recent, so a stuck row can't claim to be live forever).
- **Direct redial**: every row's call button starts an immediate WebRTC voice
  call through the existing `startVoiceCall`. It now respects the admin
  `voice_calling` flag, refuses while offline (instead of queueing a ghost call)
  or while already on a call, and ignores double taps across rows.

**Requires the matching backend update.** `call:history:update` is emitted by
the updated `services/socketService.js` — **the backend needs a redeploy for the
live updates.** If this app build reaches users before the backend is
redeployed, nothing breaks: the tab detects that the event never arrives and
falls back to a debounced re-fetch on the older `call:*` events. It is simply
slightly slower and can briefly show a stale row until the backend is updated.
