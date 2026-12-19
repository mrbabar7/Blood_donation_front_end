# Issue 2: per-request Accept/Reject loading states

Files: `src/utils/requestActionLock.ts` (pure lock), `src/hooks/useRequestActions.ts`, `src/components/DesignKit.tsx` (`SmallButton` gets optional `loading`), `src/screens/DonorDashboard.tsx` (Home card), `app/(tabs)/requests.tsx` (Requests tab), `src/i18n/translations.ts` (`acceptingLabel`, `rejectingLabel`, en + ur), `tests/requestActionLock.test.ts` (7 tests).

Root cause: neither screen tracked in-flight state, so buttons stayed tappable and a double tap sent two PUTs.

Decisions
- The app has no RTK Query; accept/reject are axios calls (`donorApi.acceptRequest/rejectRequest`) and lists are mapped inside a ScrollView, not a FlatList. I followed those conventions and added no endpoints or mutations. Backend untouched.
- Loading is keyed by request id; a synchronous lock blocks double taps before React re-renders.
- Failure feedback is the existing error modal. Success now also shows a short translated toast (`src/components/ActionToast.tsx`, strings `requestAcceptedToast` / `requestRejectedToast` in en + ur) on Home and the Requests tab; the card still leaves Home / follows to its tab as before.
