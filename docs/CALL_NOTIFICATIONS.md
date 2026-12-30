# Calls and chat notifications

The backend owns every call (`services/callLifecycleService.js` there). Pushes and socket events only say that
something changed: a phone that shows a call asks the server about it at once, and only the server accepts it.

## Parts
| Where | What |
|---|---|
| `modules/incoming-calls` | Native. Android: receives the push, rings, shows the CallStyle notification and the incoming screen, answers and rejects by itself, groups missed calls, keeps a call alive in the background. iOS: PushKit and CallKit. |
| `src/calls/engine.ts` | The one call engine: personal and support calls, reconnection, missed calls. |
| `src/calls/peer.ts` | The WebRTC audio connection. |
| `src/calls/ui` | The call screen and the bar that leads back to it. |
| `src/screens/CallHistory.tsx` | The Calls list. |
| `src/components/CallAlertsChecklist.tsx` | What this phone needs in order to ring (Profile > Call alerts setup). |

Every place that calls uses `calls.callPerson(...)` or `calls.callSupport(...)`.

## An incoming call
1. The backend sends a data-only, high priority push that lives as long as the call rings (45 s), and `call:incoming` on the socket. Both lead to the same native call, once.
2. The native side shows it at once and at the same time asks `POST /calls/:id/ringing`: a call that is over stops, the time left is corrected. A push that is more than 8 seconds old is shown only after that answer. The request carries this phone's own call key (`X-Call-Key`, given by `POST /calls/device`, stored encrypted, valid only for this session's calls).
3. Reject calls `POST /calls/:id/decline` without opening the app. Accept calls `POST /calls/:id/accept`; only when the server agrees is the app opened, where the engine takes over.
4. A call that expired, was cancelled or was answered on another phone stops ringing and says so. A missed call becomes part of one notification for all missed calls, which opens the Calls list.

The backend logs how long each step took: search its log for `[call] <call id> timing`.

## A chat message (Android)
1. The backend sends one data-only push per conversation change to every signed-in phone: the last lines, the number of unread messages, and a number that counts up (`services/chat/push.js` there).
2. `pk.blooddonation.chats` in `modules/incoming-calls` draws it without starting JavaScript: one notification per conversation, one total. Older and repeated pushes are ignored by their number.
3. A push that waited while the phone was offline is not shown as it is: the phone asks `GET /chats/notifications` once and shows what is unread now.
4. Reading a conversation anywhere removes its notification. A tap gives the conversation to `NotificationRouter`.

## What a phone can prevent
- Android 13+: without the notification permission calls ring only while the app is open. Android 14+: without the full-screen permission a locked phone shows a notification instead of the whole screen.
- Some makers stop apps in the background. Swiping the app out of the recent apps does not stop pushes on standard Android; "Force stop" blocks every push until the app is opened again. No app can change that, so nothing in the app promises that every call rings.

## Backend settings
| Variable | Meaning |
|---|---|
| `TURN_URLS` | Relay servers, comma separated. Without a relay many calls on mobile data can't connect. |
| `TURN_STATIC_AUTH_SECRET` | coturn `static-auth-secret`: a short-lived login for each user (recommended). |
| `TURN_USERNAME` / `TURN_CREDENTIAL` | For a provider with a fixed login. |
| `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_AUTH_KEY`, `IOS_BUNDLE_ID`, `APNS_PRODUCTION` | iPhone calls while the app is closed. |

`app.json > extra` still has a fixed TURN login, used only when the server gives no relay. Anyone who unpacks the app can
read it: once `TURN_*` is set on the server, change that login at the provider and remove it from `app.json`.

## Tests
- `node --experimental-strip-types --import ./tests/mocks/calls/register.mjs --test tests/calls.test.ts tests/callsWithBackend.test.mjs` (the second needs the backend repository beside this one).
- Native, after `npx expo prebuild`: `cd android && ./gradlew :incoming-calls:testDebugUnitTest`.
- Only real phones can show: ringing while the app is closed or the phone is locked, on each maker's Android; the sound; Bluetooth; and everything on an iPhone.
