// ============================================================================
// Foreground incoming-call ringtone (REQUIREMENT 1.1).
//
// When react-native-callkeep isn't available (Expo Go, or before the first
// custom dev-client/EAS build — see callKeepService.ts), the app previously
// had no ringing sound at all for a foreground call:invite: just a silent
// Alert.alert() popup the user could easily miss. This plays a real looping
// ringtone + a vibration pattern the moment a call:invite arrives in the
// foreground, and stops it immediately on accept, decline, or timeout — see
// src/context/SocketContext.tsx (owns the incoming-call state) and
// src/components/IncomingCallOverlay.tsx (the full-screen UI this backs).
//
// Uses expo-audio (this project's Expo SDK is 54; expo-av is deprecated
// there in favor of expo-audio). Lazy-required in a try/catch, same
// defensive pattern as callKeepService.ts/audioRouteService.ts, so importing
// this never crashes a build where expo-audio hasn't been installed yet.
//
// The ringtone file itself lives at assets/sounds/ringtone.mp3 — a short,
// looping two-tone ring cadence. Swap that file for your own branded
// ringtone any time; nothing else here needs to change.
// ============================================================================

import { Vibration } from "react-native";

let createAudioPlayer: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  createAudioPlayer = require("expo-audio").createAudioPlayer;
} catch {
  // expo-audio not installed/linked yet — play()/stop() below become no-ops,
  // the vibration pattern still runs on its own so an incoming call is at
  // least felt even without a build that has expo-audio compiled in.
}

// Standard phone-ring feel: buzz, pause, buzz, pause, repeat — Vibration's
// `pattern` + `repeat: true` handles the looping for us.
const VIBRATION_PATTERN = [0, 700, 400];

let player: any = null;

const getPlayer = () => {
  if (!createAudioPlayer) return null;
  if (!player) {
    try {
      player = createAudioPlayer(require("../../assets/sounds/ringtone.mp3"));
      player.loop = true;
    } catch (err) {
      console.warn("[ringtone] failed to load ringtone asset:", err);
      player = null;
    }
  }
  return player;
};

// Starts the looping ringtone + vibration. Safe to call repeatedly — a call
// already ringing just keeps ringing rather than restarting from 0.
export const startRingtone = () => {
  try {
    const p = getPlayer();
    if (p && !p.playing) {
      p.seekTo(0);
      p.play();
    }
  } catch (err) {
    console.warn("[ringtone] play failed:", err);
  }
  Vibration.vibrate(VIBRATION_PATTERN, true);
};

// Must be called the instant a call is accepted, declined, or times out —
// leaving this running is exactly the "stuck ringing" bug the requirement
// calls out.
export const stopRingtone = () => {
  try {
    if (player) {
      player.pause();
      player.seekTo(0);
    }
  } catch {
    // Nothing to stop if the player never loaded.
  }
  Vibration.cancel();
};
