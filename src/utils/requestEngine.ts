// Which request engine the server uses, and why it could not be asked when it fails.
// Pure, so tests run it directly in Node. The app always follows the server's answer
// (TB-5): without one it stays on the classic engine, but it never hides that the
// check failed (About, and a notice on the Requests screen).

export type RequestEngine = "legacy" | "v2";

/** Why the server did not answer: no connection, an older server, signed out, or a server error. */
export type EngineFailure = "offline" | "not_found" | "sign_in" | "server";

export type EngineState = {
  /** The engine that new requests use. */
  engine: RequestEngine;
  /** This user has requests of the new engine, so they stay readable after the switch goes off. */
  manageV2: boolean;
  /** False when this check failed; `engine` is then the last answer, or "legacy" without one. */
  ok: boolean;
  failure: EngineFailure | null;
};

export const LEGACY: EngineState = { engine: "legacy", manageV2: false, ok: true, failure: null };

/** The server's answer of GET /v2/engine. Servers before `manageV2` only send the engine. */
export function engineFromAnswer(data: any): EngineState {
  const engine: RequestEngine = data?.engine === "v2" ? "v2" : "legacy";
  return { engine, manageV2: engine === "v2" || data?.manageV2 === true, ok: true, failure: null };
}

export function engineFailure(err: any): EngineFailure {
  const status = Number(err?.response?.status) || 0;
  if (!status) return "offline";
  if (status === 404) return "not_found";
  if (status === 401 || status === 403) return "sign_in";
  return "server";
}

/**
 * After a failed check. A dropped connection or a server error is not an answer, so the
 * last one stays; an older server (404) and a signed-out user are always classic.
 */
export function engineAfterFailure(last: EngineState | null, failure: EngineFailure): EngineState {
  const keep = (failure === "offline" || failure === "server") && last ? last : LEGACY;
  return { engine: keep.engine, manageV2: keep.manageV2, ok: false, failure };
}

/** The new Requests screen and the dock are reachable: new requests, or existing ones to finish. */
export const showsV2 = (s: Pick<EngineState, "engine" | "manageV2">) => s.engine === "v2" || s.manageV2;

/** Text key of the engine name (About). */
export const engineNameKey = (s: EngineState) =>
  !s.ok ? "lc2EngineUnknown" : s.engine === "v2" ? "lc2EngineNew" : s.manageV2 ? "lc2EngineClassicManage" : "lc2EngineClassic";

/** Text key of the reason under a failed check. */
export const engineFailureKey = (f: EngineFailure) =>
  ({ offline: "lc2EngineOffline", not_found: "lc2EngineNotFound", sign_in: "lc2EngineSignIn", server: "lc2EngineServer" })[f];

/** The host of the API address, for About. */
export function serverHost(url: string): string {
  try {
    return new URL(url).host || String(url);
  } catch {
    return String(url || "-");
  }
}
