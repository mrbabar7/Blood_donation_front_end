// Calls for the rest of the app: `calls` places them, useCurrentCall shows the one going on.
import { useSyncExternalStore } from "react";
import { RTCPeerConnection, mediaDevices } from "react-native-webrtc";
import IncomingCalls from "../../modules/incoming-calls";
import { callApi } from "../api/call";
import { newIdempotencyKey } from "../api/requests";
import { TURN_CREDENTIAL, TURN_URL, TURN_USERNAME } from "../config";
import { checkAndRequestPermission } from "../services/permissionService";
import { callAudio } from "./audio";
import { createCallEngine } from "./engine";
import { loadIceServers, type IceServer } from "./iceServers";
import { Peer } from "./peer";

const BUNDLED: IceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  ...(TURN_URL ? [{ urls: TURN_URL, username: TURN_USERNAME, credential: TURN_CREDENTIAL }] : []),
];
const ICE_FRESH_MS = 5 * 60_000;
let ice: { at: number; list: Promise<IceServer[]> } | null = null;
function iceServers() {
  if (!ice || Date.now() - ice.at > ICE_FRESH_MS) ice = { at: Date.now(), list: loadIceServers(() => callApi.iceConfig(), BUNDLED) };
  return ice.list;
}

async function allowMicrophone() {
  const allowed = await checkAndRequestPermission("microphone");
  if (allowed === "denied" || allowed === "blocked") throw new Error("microphone not allowed");
}

export const calls = createCallEngine({
  api: {
    start: (body) => callApi.start(body).then((r) => r.data),
    state: (id) => callApi.state(id).then((r) => r.data),
    accept: (id) => callApi.accept(id).then((r) => r.data),
    end: (id) => callApi.end(id),
    connected: (id) => callApi.connected(id),
    missed: () => callApi.missed().then((r) => r.data.digest),
    missedSeen: (before) => callApi.missedSeen(before),
    iceServers,
  },
  native: IncomingCalls,
  audio: callAudio,
  allowMicrophone,
  async microphone() {
    await allowMicrophone();
    return mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } as any, video: false });
  },
  createConnection: (servers) => new RTCPeerConnection({ iceServers: servers }),
  createPeer: (o) => new Peer(o),
  newKey: newIdempotencyKey,
});
IncomingCalls.listen(calls.onNative);
calls.pickUp(); // the answer that started the app

/** The call going on, just ended, or null. */
export const useCurrentCall = () => useSyncExternalStore(calls.onCall, calls.current);
/** Missed calls that the person has not looked at. */
export const useMissedCalls = () => useSyncExternalStore(calls.onMissed, calls.missedTotal);
