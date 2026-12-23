// "Add Another Donor for This Unit" / "Find Another Donor" (RL-04, RL-21): the seeker
// picks a donor through the usual search, then the donor's profile sends the new
// card to the SAME request instead of starting a new one. This module remembers
// which request the seeker is adding to, for 30 minutes at most, so a later
// unrelated search never adds to an old request by mistake. No imports.
export type AddTarget = { requestId: string; bloodGroup: string; setAt: number };

const TTL_MS = 30 * 60 * 1000;
let target: AddTarget | null = null;

export function setAddTarget(requestId: string, bloodGroup: string, now = Date.now()) {
  target = { requestId, bloodGroup, setAt: now };
}

/** The target if it is still fresh and the donor's blood group matches the request. */
export function getAddTarget(donorBloodGroup: string | undefined, now = Date.now()): AddTarget | null {
  if (!target) return null;
  if (now - target.setAt > TTL_MS) {
    target = null;
    return null;
  }
  return donorBloodGroup && donorBloodGroup === target.bloodGroup ? target : null;
}

export function clearAddTarget() {
  target = null;
}
