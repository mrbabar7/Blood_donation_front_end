// Picks the ICE servers for a call. The backend (GET /calls/ice-config) hands out per-user,
// time-limited TURN credentials; the static config bundled in the app (src/config.ts) is only
// the fallback when that request fails, so a backend hiccup never prevents a call.
export type IceServer = { urls: string | string[]; username?: string; credential?: string };

const validServer = (s: any): s is IceServer => {
  if (!s || typeof s !== "object") return false;
  const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
  if (!urls.length || !urls.every((u: any) => typeof u === "string" && /^(stun|stuns|turn|turns):/i.test(u))) return false;
  // TURN entries must carry credentials; a TURN url without them can only fail.
  const isTurn = urls.some((u: string) => /^turns?:/i.test(u));
  if (isTurn && !(typeof s.username === "string" && s.username && typeof s.credential === "string" && s.credential)) return false;
  return true;
};

const relays = (s: IceServer) => [s.urls].flat().some((u) => /^turns?:/i.test(u));

/**
 * The server's list, or the bundled one. Two phones on mobile data often reach each other only through
 * a relay (TURN), so when the server's list has none the bundled relay is added.
 */
export function resolveIceServers(fetched: unknown, fallback: IceServer[]): IceServer[] {
  const list = Array.isArray(fetched) ? fetched.filter(validServer) : [];
  if (!list.length) return fallback;
  return list.some(relays) ? list : [...list, ...fallback.filter(relays)];
}

/** Races the request against a timeout so a slow network never delays ringing / answering. */
export async function loadIceServers(
  request: () => Promise<{ data?: { iceServers?: unknown } }>,
  fallback: IceServer[],
  timeoutMs = 2500,
): Promise<IceServer[]> {
  try {
    const res = await Promise.race([
      request(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("ice-config timeout")), timeoutMs)),
    ]);
    return resolveIceServers(res?.data?.iceServers, fallback);
  } catch {
    return fallback;
  }
}
