// Pure helpers for the Requests tab list state (moved out of app/(tabs)/requests.tsx unchanged,
// so the behaviour can be tested with the real code). No React, no I/O.

/** Seeker list: cancelled-by-seeker rows are never shown (same rule as before). */
export function visibleSeekerRequests(rows: any[] | null | undefined): any[] {
  return (rows ?? []).filter((r: any) => r.status !== "cancelled_by_seeker");
}

/** Appends an older history page without duplicates; existing rows (and their order) are untouched. */
export function mergeHistoryPage(prev: any[], rows: any[]): any[] {
  const seen = new Set(prev.map((r) => r._id));
  return [...prev, ...rows.filter((r: any) => !seen.has(r._id))];
}

export type StatusUpdatePayload = {
  requestId?: string;
  status?: string;
  [k: string]: any;
};

/** Applies a "blood_request_status_updated" socket payload to the one matching row only. */
export function patchRequestStatus(prev: any[], payload: StatusUpdatePayload): any[] {
  return prev.map((r) =>
    r._id === payload.requestId
      ? {
          ...r,
          status: payload.status,
          expiresAt: payload.expiresAt ?? r.expiresAt,
          lockedAt: payload.lockedAt ?? r.lockedAt,
          releasedAt: payload.releasedAt ?? r.releasedAt,
          donationStartedAt: payload.donationStartedAt ?? r.donationStartedAt,
          seekerAgreedAt: payload.seekerAgreedAt ?? r.seekerAgreedAt,
          donorMarkedDonatedAt: payload.donorMarkedDonatedAt ?? r.donorMarkedDonatedAt,
          donorUnableReason: payload.donorUnableReason || r.donorUnableReason,
          seekerNotYetAt: payload.seekerNotYetAt ?? r.seekerNotYetAt,
          seekerNotYetCount: payload.seekerNotYetCount ?? r.seekerNotYetCount,
          lastNudgeAt: payload.lastNudgeAt ?? r.lastNudgeAt,
        }
      : r,
  );
}
