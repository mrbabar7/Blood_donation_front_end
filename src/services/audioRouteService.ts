// ============================================================================
// Call audio routing — speakerphone on/off during an active voice call.
//
// react-native-webrtc (already used for the call itself, see
// app/call/[requestId].tsx) does not expose a way to switch between the
// earpiece and the speaker; that's a device audio-routing concern, not a
// WebRTC one. react-native-incall-manager is the standard companion library
// for this — it also handles the proximity sensor (screen off near your ear)
// and puts the OS audio session into "in call" mode so ringtones/other apps
// duck correctly.
//
// Same lazy-require-in-try/catch pattern as callKeepService.ts: importing
// this module must never crash an environment where the native module isn't
// linked yet (Expo Go, or a JS-only preview build before a custom dev-client
// / EAS build has actually compiled react-native-incall-manager in). Every
// function below degrades to a safe no-op in that case — the call itself
// (audio via WebRTC) still works, it just always uses the default route
// (earpiece) instead of letting the user switch to speaker.
// ============================================================================

import { startCallForegroundService, stopCallForegroundService } from "./callForegroundService";

let InCallManager: any = null;
try {
  // Depending on the installed version/bundler interop the singleton is either
  // the module's `default` export or the module itself — accept both instead
  // of silently ending up with `undefined` (which would turn every function
  // below into a no-op and leave the OS audio session in its default,
  // non-call mode — the root of echo/one-way-audio on some devices).
  const mod = require("react-native-incall-manager");
  InCallManager = mod?.default ?? mod;
} catch {
  // Not linked — start/stop/setSpeakerphoneOn below all become no-ops.
}

// Guards start/stop so they always pair 1:1 no matter how many code paths
// (self hangup, remote hangup, unmount, timeout) end up calling stop.
let sessionActive = false;

// Call once when a voice call screen mounts. Puts the device into "in call"
// audio mode (routes through the earpiece by default, engages the proximity
// sensor) — mirrors what the native Phone app does the moment a call connects.
export const startCallAudioSession = (peerName?: string) => {
  // Keeps the call alive when the user switches to another app (Android foreground service with the
  // microphone type). Independent of InCallManager and safe to call repeatedly.
  startCallForegroundService(peerName).catch(() => {});
  if (!InCallManager || sessionActive) return;
  try {
    // media:"audio" => voice-communication mode (Android MODE_IN_COMMUNICATION /
    // iOS playAndRecord + voiceChat). That mode is what enables the platform's
    // acoustic echo canceller and routes the mic ONLY into the outgoing
    // WebRTC stream — without it, the speaker output bleeds back into the
    // mic and the far side hears themselves.
    InCallManager.start({ media: "audio" });
    sessionActive = true;
    // The OS-level mic must never be muted here — mute/unmute is handled per
    // track on the call screen (track.enabled), so a stale OS mute from a
    // previous call can't leave the other side hearing nothing.
    if (typeof InCallManager.setMicrophoneMute === "function") {
      InCallManager.setMicrophoneMute(false);
    }
    // Route is deliberately left to the system default here: earpiece, or a
    // wired/Bluetooth headset if one is connected. The speaker button opts in.
  } catch (err) {
    console.warn("[audioRoute] start failed:", err);
  }
};

// Call once when the call screen unmounts/ends, for any reason — releases
// the proximity sensor and audio session back to normal, or the earpiece
// proximity behavior can linger after the call is actually over.
export const stopCallAudioSession = () => {
  stopCallForegroundService().catch(() => {}); // every call-end path ends up here
  if (!InCallManager || !sessionActive) return;
  sessionActive = false;
  try {
    InCallManager.stop();
  } catch {
    // Nothing to release if it was never started.
  }
};

// Toggles between the earpiece (default, quiet/private) and the loudspeaker.
export const setSpeakerphoneOn = (on: boolean) => {
  if (!InCallManager) return;
  try {
    // "Force" variant: a plain setSpeakerphoneOn() can be overridden again by
    // the proximity sensor / auto-routing a moment later.
    // Turning it OFF hands routing back to the system (null) rather than
    // forcing the earpiece, so a connected headset is still respected.
    if (typeof InCallManager.setForceSpeakerphoneOn === "function") {
      InCallManager.setForceSpeakerphoneOn(on ? true : null);
    }
    InCallManager.setSpeakerphoneOn(on);
  } catch (err) {
    console.warn("[audioRoute] setSpeakerphoneOn failed:", err);
  }
};

export const isAudioRouteAvailable = () => !!InCallManager;
