// New Request Lifecycle API (engine "v2"). Grows step by step in Phase 1.
// The app follows the server's answer to decide which engine to use (blocker TB-5):
// while the REQUEST_LIFECYCLE_V2 switch is off the server answers "legacy" and every
// other /v2 endpoint answers 404, so nothing changes for users.
import { apiClient } from "./client";

export type RequestEngine = "legacy" | "v2";

export const requestsV2Api = {
  engine: () => apiClient.get<{ success: boolean; engine: RequestEngine }>("/v2/engine"),
};

/** Any failure (offline, old server, 404) means the legacy engine. */
export async function fetchRequestEngine(): Promise<RequestEngine> {
  try {
    const res = await requestsV2Api.engine();
    return res.data?.engine === "v2" ? "v2" : "legacy";
  } catch {
    return "legacy";
  }
}
