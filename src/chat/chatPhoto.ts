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
