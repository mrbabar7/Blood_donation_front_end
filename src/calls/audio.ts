// The phone's sound during a call: call mode (which also cancels echo), earpiece or loudspeaker, the
// sensor that turns the screen off at the ear, and the tone the caller hears while the other phone rings.
// A connected headset is chosen by the system. Without the native part all of this does nothing.
let manager: any = null;
try {
  const mod = require("react-native-incall-manager");
  manager = mod?.default ?? mod;
} catch {
  // not in this build
}

let on = false;
let ringing = false;
const attempt = (job: () => void) => {
  if (!manager) return;
  try { job(); } catch (err) { console.warn("[call] audio:", err); }
};

export const callAudio = {
  start() {
    if (on) return;
    on = true;
    attempt(() => {
      manager.start({ media: "audio" });
      // A mute left over from another call. This app mutes its own track instead.
      manager.setMicrophoneMute?.(false);
    });
  },
  stop() {
    callAudio.ringback(false);
    if (!on) return;
    on = false;
    attempt(() => manager.stop());
  },
  speaker(loud: boolean) {
    attempt(() => {
      // Off gives the choice back to the system, so that a headset is used when there is one
      manager.setForceSpeakerphoneOn?.(loud ? true : null);
      manager.setSpeakerphoneOn(loud);
    });
  },
  ringback(play: boolean) {
    if (play === ringing) return;
    ringing = play;
    attempt(() => (play ? manager.startRingback?.("_DTMF_") : manager.stopRingback?.()));
  },
};
