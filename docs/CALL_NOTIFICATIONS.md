# Call notifications: foreground, background, killed, offline

Backend state is authoritative. Push payloads and Socket.IO events are signals; every client action re-checks the server.

## State machine (backend: `services/callStateService.js`)
`ringing` -> `accepted` -> `completed` | `rejected` | `busy` | `missed`.
Each call has `expiresAt = start + 45 s`. Every transition out of `ringing` is one atomic, idempotent update (accept/decline only while unexpired). A durable sweeper (`startCallExpirySweeper`, every 5 s and at boot, safe on several instances; `GET|POST /calls/internal/tick` with `CRON_SECRET` for hosts without a long-running process) turns overdue calls into `missed`, then sends exactly one MISSED_CALL push (atomic `missedNotifiedAt` claim). BullMQ was not used: the project has no Redis, and this follows the existing request-flow scheduler pattern (Mongo-backed). Swapping in BullMQ later only means calling `expireOne(callId)` from a delayed job.

## Messages
| type | transport | purpose |
|---|---|---|
| INCOMING_CALL | data-only FCM, high priority, TTL = remaining ring time (<= 45 s), collapseKey `call_<id>`; re-validated server-side right before sending | Notifee ring with Accept/Decline |
| CALL_CANCELLED | data-only FCM | remove a still-visible ring (cancel, answered, declined, expired) |
| MISSED_CALL `{type, callerId, callerName, timestamp}` | visible notification, 24 h TTL | tap -> Call History (missed banner + Call back); never the call screen |
| CALL_DECLINED | notification, only if the caller has no live socket | tell caller |

REST: `GET /calls/:id/state`, `POST /calls/:id/accept` (409 `CALL_EXPIRED`/`CALL_NOT_RINGING` when late), `POST /calls/:id/decline` (idempotent). Socket additions (additive): `call:invalid` (late accept), replay of a still-ringing `call:invite` (`replay: true`) on reconnect, `call:missed` now also dismisses the callee's ring UI.

## Client flow
- Foreground: unchanged (socket `call:invite` -> overlay/CallKeep -> `GlobalCallHost` -> call screen). A push arriving while the app is open raises no notification.
- Background/killed (Android): `callPush.ts` (registered once through `pushHandlers.registerPushHandlers`) checks `/calls/:id/state`, then shows a Notifee notification on channel `incoming_calls` (HIGH, sound, vibration, looping, `timeoutAfter` = remaining time, full-screen action).
  - Decline: headless `POST /decline`, no app launch.
  - Accept: stores a pending action, shows a silent "Connecting..." notification, launches the app. `CallNotificationHost` waits for session + navigator + socket, requests the mic permission, calls `POST /accept`, then opens the call screen through the existing flow. Late/expired -> message, no call screen.
  - Tap: launches the app; the host re-validates and uses the normal in-app incoming-call UI if still ringing.
- iOS: Notifee action buttons are not the iOS mechanism. A PushKit token uses the existing VoIP/CallKit path; otherwise an alert push whose tap goes through the same host re-validation.

## OS limits and native requirements (verify on physical devices)
- Needs a dev-client/EAS build (Notifee and RN Firebase are native); not Expo Go. Notifee and `USE_FULL_SCREEN_INTENT` were already in the project; no `app.json` changes were made.
- Android 14+: full-screen intents on the lock screen need the app to be a calling app/granted by the user; otherwise you get a heads-up notification. Android 13+: notification permission required. OEM battery savers can delay or drop data pushes.
- An old app build that lacks `callPush.ts` will not show anything for the new data-only INCOMING_CALL push; ship the app update before (or together with) the backend.
- iOS VoIP: a PushKit token is not an FCM token, so the backend now sends VoIP pushes straight to APNs (`services/apnsVoipService.js`, built-in `http2`/`crypto`, no new package). It activates only when these env vars are set: `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_AUTH_KEY` (.p8 contents or base64), `IOS_BUNDLE_ID`, and `APNS_PRODUCTION` (`false` for sandbox/TestFlight-debug tokens, `true` for App Store builds). Until set, behaviour is the old one. If the VoIP send fails, the alert push is used. The request format is unit-tested; delivery to a real iPhone cannot be verified without your Apple key and a device.
- A zero FCM TTL is not used (it can drop a ring that is a second from delivery); TTL = remaining ring window is the documented fallback.
- In the short window where the app is backgrounded but its process and socket are still alive, both the socket ring and the notification can appear; check this on device.

## Tests
- Backend: `npm run test:calls` (24 tests incl. APNs request/JWT; call tests: state machine, races, expiry idempotency, push payloads, stale-push suppression, MISSED_CALL payload, foreground happy-path regression).
- Frontend: `node --experimental-strip-types --test tests/callNotificationLogic.test.ts` (11 tests).
- Not automated (needs devices): the QA checklist: foreground, background, killed, locked, offline > 45 s; Accept, Decline, caller cancel, expiry, duplicate/late taps, reconnect; missed-call tap never opens CallScreen.

---

# Call refactor audit (Spec 2) - findings, changes, setup, limits

## Repository findings (what already existed, so nothing was rebuilt)
- Workflow: Expo SDK 54 (managed + config plugins / prebuild), React Native 0.81.5, React 19.1, New Architecture on, EAS (`development` / `preview` / `production`), `expo-dev-client`. Not Expo Go compatible.
- Media engine: `react-native-webrtc` ^124 + `@config-plugins/react-native-webrtc` + `react-native-incall-manager` (voice only). Compatibility of v124 with RN 0.81 / New Architecture was **not** verified (needs a real build). It was not replaced.
- One state machine: `services/callStateService.js` (`ringing -> accepted -> completed | rejected | busy | missed`, 45 s `expiresAt`, atomic transitions, durable sweeper, one MISSED_CALL push via `missedNotifiedAt`). One set of socket events (`call:invite|accept|reject|ready|offer|answer|ice-candidate|end|busy|invalid`, `call:history:update`). REST: `GET /calls/:id/state`, `POST /calls/:id/accept|decline`, history.
- Android incoming: FCM data push -> Notifee full-screen notification (`callPush.ts`). iOS: PushKit token -> backend sends VoIP push straight to APNs (`apnsVoipService.js`) -> CallKit via `react-native-callkeep`.
- Spec routes `initiate` / `end` / `missed`: **deliberately not added as REST**. Initiate, end and the missed transition are the socket events + sweeper above; a second REST path would be a parallel state machine.

## Changes in this round
1. **Signaling authorization (security gap).** Before: any authenticated socket could `call:invite` any user id, or relay SDP/ICE/end/busy to any user id with any `requestId`. Now `services/callAuthService.js` is checked in `socketService.js` on every `call:*` event: the two users must be exactly the seeker and the donor-user of that `DonationRequest`; starting a call also requires a chat-open status (same set as chat). Participants are cached 30 s single-flight (an ICE burst = one query); a lookup failure denies. Rejected invites answer the caller with `call:end`; a rejected accept answers `call:invalid {reason:"forbidden"}`.
   - Trade-off: `call:invite` now does two small reads before ringing the foreground socket (was none).
   - Edge: if a `DonationRequest` were hard-deleted mid-call, `call:end` would no longer relay for that call (the sweeper still finalizes the record).
2. **Scoped TURN credentials.** New `GET /calls/ice-config` returns STUN + per-user, time-limited TURN credentials (coturn `use-auth-secret` HMAC format, default 1 h). The call screen fetches it (2.5 s cap) and falls back to the bundled config, so a backend problem never blocks a call.
3. Tests: `tests/callAuth.test.js` (9), `tests/iceServers.test.ts` (4); `npm run test:calls` includes the new backend file.

## Backend environment (new, all optional)
| var | meaning |
|---|---|
| `TURN_URLS` | comma list, e.g. `turn:turn.example.com:3478?transport=udp,turns:turn.example.com:443?transport=tcp` |
| `TURN_STATIC_AUTH_SECRET` | coturn `static-auth-secret` -> ephemeral credentials (recommended) |
| `TURN_CREDENTIAL_TTL_SEC` | 60..86400, default 3600 |
| `TURN_USERNAME` / `TURN_CREDENTIAL` | fixed-credential provider fallback |
| `ICE_STUN_URLS` | default `stun:stun.l.google.com:19302` |
| `CALL_AUTH_CACHE_MS` | participant cache, default 30000 |
Existing: `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_AUTH_KEY`, `IOS_BUNDLE_ID` (`com.blooddonation.app`), `APNS_PRODUCTION`, `CRON_SECRET`, `CALL_RING_WINDOW_MS`, `CALL_SWEEP_INTERVAL_MS`. Keep all in the host's secret store, never in git or the app bundle. FCM uses the Firebase service account already configured in `config/firebaseAdmin.js`; the Android package is `com.blooddonation.app`.

## ACTION REQUIRED: credentials currently shipped in the app
`app.json -> extra` contains a static `turnUsername` / `turnCredential` (and a Google Maps key under `android.config`). Anything in `extra` is readable by anyone who unpacks the app. After setting the `TURN_*` variables above and shipping this build, **rotate the old TURN credential** at the provider and remove those two `extra` fields (they are only the fallback). They were left untouched here so existing builds keep working.

## TURN: cost and operations (free does not mean zero-cost)
STUN-only fails on symmetric NAT / many mobile carriers. Self-hosting coturn needs a public VM with static IP, UDP 3478 + TCP/TLS 443 (and a relay port range) open, a TLS certificate for `turns:`, bandwidth (a relayed Opus voice call is roughly 30-60 kbps each way, so ~0.3-0.5 MB/min per relayed call), monitoring, and restricting relays to public addresses (`denied-peer-ip` for private ranges). A hosted TURN plan trades that for a monthly fee.

## Platform feasibility and permissions (do not over-promise)
- iOS: PushKit VoIP pushes must be reported to CallKit immediately; they are used only for incoming calls here. `UIBackgroundModes`: `remote-notification` (app.json) + `voip` and `audio` (added by `plugins/withCallKeep.js`) are justified by PushKit/CallKit and in-call audio. Requires Apple Developer "Push Notifications" capability and an APNs auth key (.p8). Force-quit, Focus/notification settings, network loss and an invalid/expired token can all prevent a ring; delivery is never guaranteed.
- Android: data-only high-priority FCM -> Notifee full-screen notification. Android 14+ restricts full-screen intents (user/Play "calling app" eligibility; otherwise a heads-up notification), Android 13+ needs the notification permission, OEM battery managers and **force-stop** stop all FCM delivery until the user reopens the app. A cold-started fully-killed ring is therefore best-effort.
- Permissions added by `withCallKeep.js` (pre-existing): `MANAGE_OWN_CALLS` is justified (CallKeep runs `selfManaged: true`, which requires it); `FOREGROUND_SERVICE` is a normal permission CallKeep's service may use. **`READ_PHONE_STATE` and `BIND_TELECOM_CONNECTION_SERVICE` look unnecessary** for a self-managed voice-over-IP app (the latter is a service attribute, not a requestable permission) and `READ_PHONE_STATE` adds Play review/privacy surface. They were NOT removed here because that can only be validated on a device build: remove them in the plugin, build, and confirm incoming/outgoing calls still work on Android 12-15. `CAMERA` in `app.json` exists for chat photos; the call screen is voice-only.

## Not implemented / not verified
- No missed-call entry inside the chat thread: missed calls appear in Call History (Calls tab, banner + call back) and as the MISSED_CALL notification. A chat entry needs a new message type in `messageModel` / chat UI; not added to avoid touching working chat.
- No native Android Telecom/ConnectionService rework, no media-engine migration, no new REST initiate/end/missed.
- Nothing below was run on a device or in a native build. Backend + pure-logic unit tests only.

## Manual device test matrix (all NOT RUN - fill in per device/OS)
Foreground | background | swiped away | force-stopped (Android) / force-quit (iOS) | locked screen | notification permission denied | microphone permission denied | battery saver / OEM restrictions | airplane mode then recover (ring replay on reconnect) | invalid FCM/VoIP token | push failure | ICE failure (block UDP; with and without TURN) | stale notification action (accept after 45 s / after caller cancel) | repeated Accept / Decline taps | caller hangs up while callee is connecting | duplicate socket events | a stranger user id / foreign `requestId` in `call:invite`, `call:offer`, `call:ice-candidate` (must be ignored; covered by unit tests, confirm live).
