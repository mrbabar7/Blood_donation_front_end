// Whether this build's server is reachable and offers the Request Lifecycle, for the
// About screen. Pure, so tests run it directly in Node.

/** Why the server did not answer: no connection, an older server, signed out, or a server error. */
export type ServerFailure = "offline" | "not_found" | "sign_in" | "server";

export function serverFailure(err: any): ServerFailure {
  const status = Number(err?.response?.status) || 0;
  if (!status) return "offline";
  if (status === 404) return "not_found";
  if (status === 401 || status === 403) return "sign_in";
  return "server";
}

/** Text key of the reason under a failed check. */
export const serverFailureKey = (f: ServerFailure) =>
  ({ offline: "lc2ServerOffline", not_found: "lc2ServerNotFound", sign_in: "lc2ServerSignIn", server: "lc2ServerError" })[f];

/** The host of the API address, for About. */
export function serverHost(url: string): string {
  try {
    return new URL(url).host || String(url);
  } catch {
    return String(url || "-");
  }
}
