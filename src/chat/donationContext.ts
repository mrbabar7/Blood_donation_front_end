// The donation request shown at the top of a donor and seeker chat
// (GET /chat/:requestId/context). Pure helpers so they can be unit tested.
export type DonationContext = {
  requestId: string;
  side: "seeker" | "donor";
  /** "v2": a Request Lifecycle card; its own screens show the status, so no card here. */
  engine?: "legacy" | "v2";
  status: string;
  bloodGroup: string;
  city: string;
  requestedAt: string | null;
  canWrite: boolean;
  history: { status: string; at: string }[];
};

const LIFECYCLE_LABEL: Record<string, string> = {
  pending: "lcStPending",
  accepted: "lcStAccepted",
  locked: "lcStLocked",
  on_hold: "lcStOnHold",
  donation_started: "lcStDonationStarted",
  seeker_not_yet: "lcStSeekerNotYet",
  donation_agreed: "lcStDonationAgreed",
  completed: "lcStCompleted",
  released: "lcStReleased",
  donor_unable: "lcStDonorUnable",
  reported: "lcStReported",
  expired: "lcStExpired",
};

/** Text key for one step: lifecycle labels from the main translations, the rest from ours. */
export function donationStepKey(status: string): { key: string; org: boolean } {
  if (status === "donor_marked_donated") return { key: "dsStepDonorDonated", org: true };
  const k = LIFECYCLE_LABEL[status];
  return k ? { key: k, org: false } : { key: "dsStepUpdated", org: true };
}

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

/** Whether the chat shows the request card for this context. */
export const showsRequestCard = (c: { engine?: string; status?: string } | null | undefined): boolean => !!c && c.engine !== "v2" && !!c.status;
