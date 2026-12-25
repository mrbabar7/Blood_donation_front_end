// The request behind a chat (GET /chat/:requestId/context). Pure helpers so they can be
// unit tested.
export type DonationContext = {
  /** "v2": a lifecycle request. "earlier": one made before it; the fields below are set. */
  engine: "v2" | "earlier";
  canWrite: boolean;
  /** Its result, as a final status key of the request screens. */
  status: string;
  bloodGroup: string;
  city: string;
};

/**
 * Image source for a chat photo. New photos come as a server path that opens only
 * with the signed-in person's token; older photos are full links and load as before.
 */
export function chatPhotoSource(url: string, apiUrl: string, token: string | null): { uri: string; headers?: Record<string, string> } {
  if (!url.startsWith("/")) return { uri: url };
  // Until the token is read, show nothing; the address changes once it is there, so
  // the image loads then instead of staying on its failed state.
  if (!token) return { uri: "" };
  return { uri: `${apiUrl}${url}`, headers: { Authorization: `Bearer ${token}` } };
}

/** Only a request from before the Request Lifecycle is shown in the chat. */
export const showsRequestCard = (c: { engine?: string; status?: string } | null | undefined): boolean => c?.engine === "earlier" && !!c.status;
