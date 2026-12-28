// Registers this phone for calls: its push tokens, and the key with which it answers and rejects a call
// while the app is closed. The key belongs to this login only and ends with it.
import { Platform } from "react-native";
import IncomingCalls from "../../modules/incoming-calls";
import { callApi } from "../api/call";

let latest = "";

async function register(fcmToken: string) {
  latest = fcmToken;
  if (!IncomingCalls.available) return;
  const send = (hasKey: boolean) =>
    callApi.registerDevice({ fcmToken, platform: Platform.OS, hasKey, ...(IncomingCalls.voipToken() ? { voipToken: IncomingCalls.voipToken() } : {}) }).then((r) => r.data);
  const known = IncomingCalls.session();
  let answer = await send(!!known);
  // The key on this phone is for an earlier login: get one for this login
  if (!answer.key && answer.sessionId !== known) answer = await send(false);
  if (answer.key && !IncomingCalls.signIn(answer.sessionId, answer.key)) console.warn("[call] the call key could not be stored on this phone");
}

export const registerForCalls = (fcmToken: string) => {
  register(fcmToken).catch((err) => console.warn("[call] this phone is not registered for calls:", err?.response?.status ?? err?.message));
};
// iOS gives the token for calls when it is ready, which can be later
IncomingCalls.listen((e) => { if (e.event === "token" && latest) registerForCalls(latest); });
