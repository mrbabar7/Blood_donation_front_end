# Phase 1 - on-device benchmarking procedure

**Status: no physical device was available during Phase 1, so on-device speed is
UNVERIFIED.** Everything below is the procedure for producing the numbers.
Do not quote speed-ups until you have them from this procedure.

## 0. Ground rules
- Same phone, same network, same account/server for every run. Release-like build only
  (`eas build -p android --profile preview` -> APK). Never measure a dev client.
- Build TWO APKs: **A** = the original zip, **B** = the Phase 1 zip. Keep the launcher's
  package id the same (`com.blooddonation.app`) and install one at a time (`adb install -r`).
- Alternate A,B,A,B... for >= 10 runs each; report median and p90, not the best run.
- Signed-in state is the case that matters (session restore); also run once signed out.
- The splash minimum was cut from 4300 ms to 2580 ms (a constant, `SPLASH_SPEED`). To see
  the effect of the *other* changes, compare the marks below, not just time-to-home.

## 1. Native cold start (process start -> first frame)
```bash
PKG=com.blooddonation.app
adb shell cmd package resolve-activity --brief $PKG | tail -1      # confirm the launcher activity
for i in $(seq 1 10); do
  adb shell am force-stop $PKG; sleep 2
  adb shell am start -W -n $PKG/.MainActivity | grep -E "TotalTime|WaitTime"
  sleep 8
done
```
`TotalTime` ends at the first drawn frame (native splash). It does NOT include JS, so it
will look equal for A and B. JS-side time comes from section 2.

## 2. JS timeline marks (add temporarily, never commit)
Create `src/perf.ts`:
```ts
const t0 = Date.now();
const marks: Record<string, number> = {};
export function mark(name: string) {
  if (marks[name] !== undefined) return;
  marks[name] = Date.now() - t0;
  console.log(`[perf] ${name} +${marks[name]}ms`);
}
```
Insert (line numbers are for the Phase 1 source; search for the quoted code in A):

| Mark | File / place | Measures |
|---|---|---|
| `js_start` | `app/_layout.tsx`, first line after the imports (next to `warmSessionCache()`, ~l.45) | JS bundle load + module init |
| `fonts_ready` | `app/_layout.tsx` right after `if (!fontsReady) return null;` (~l.91) | font gate |
| `restore_begin` | `src/context/AuthContext.tsx`, first line inside the restore `(async () => {` (~l.80) | |
| `restore_end` | same file, just before `setBooting(false)` (~l.135) | **session restoration** (includes the `/auth/verify` round trip) |
| `splash_done` | `app/index.tsx`, inside `navigateNext` (~l.44) | end of the splash minimum |
| `home_mounted` | first `useEffect` of `app/(tabs)/home.tsx` | **screen readiness (shell)** |
| `home_data` | same screen, after its first list/data response renders | **screen readiness (content)** |

`restore_end - restore_begin` is the number that Phase 1's token cache / parallel reads /
removed `/user/profile` call are expected to move. `fonts_ready` and `splash_done` should
not change except for the splash constant.

Collect:
```bash
adb logcat -c
adb shell am force-stop $PKG; adb shell am start -n $PKG/.MainActivity
adb logcat -d -s ReactNativeJS:V | grep "\[perf\]"
```
(release builds keep `console.log` unless a babel plugin strips it; this project does not.)

## 3. API latency
Temporarily wrap the axios instance in `src/api/client.ts` (search `apiClient.interceptors.request.use`):
```ts
apiClient.interceptors.request.use((c) => { (c as any).__t = Date.now(); return c; });   // register BEFORE the auth interceptor
apiClient.interceptors.response.use(
  (r) => { console.log(`[perf] ${r.config.method} ${r.config.url} ${Date.now() - (r.config as any).__t}ms`); return r; },
  (e) => { console.log(`[perf] ${e.config?.url} FAIL ${Date.now() - (e.config as any)?.__t}ms`); return Promise.reject(e); },
);
```
Also count requests during startup: `adb logcat -d -s ReactNativeJS:V | grep -c "\[perf\] get\|post"`.
Expected difference A -> B, from the code: one fewer request at start (`GET /user/profile`).

Server-side share (separates network/serverless cold start from app cost):
```bash
curl -s -o /dev/null -w "dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}\n" \
  -H "Authorization: Bearer $TOKEN" "$API_URL/auth/verify"
```
Run it 10x, once after 10+ minutes idle (serverless cold start) and once back to back.

## 4. Interaction smoothness
```bash
adb shell dumpsys gfxinfo $PKG reset
# ... switch between the 4 tabs 20 times, scroll the requests list ...
adb shell dumpsys gfxinfo $PKG | grep -E "Total frames|Janky frames|50th|90th|95th|99th"
```
Re-render counts: React DevTools Profiler on a dev build (counts only; never timings).
Phase 1 expects fewer renders of `useSocket()` screens during a call and fewer tab-count requests.

## 5. Keystore cost (the thing the token cache removes)
Log around one `SecureStore.getItemAsync` in `src/services/sessionStorage.ts`
(`readAccessFromStore`) with `Date.now()` before/after and `console.log("[perf] keystore_read Nms")`.
On A this prints once per API request; on B once per app launch. Multiply by your request
count to size the saving; this per-read cost differs a lot between devices.

## 6. Report template
`device / Android version / build id / network` then, for A and B: n, median, p90 of
`js_start`, `fonts_ready`, `restore_end - restore_begin`, `splash_done`, `home_mounted`,
`home_data`, request count to `home_data`, jank %.
