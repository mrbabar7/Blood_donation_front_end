// What the Profile page shows. The mode decides, together with what the server last said
// about the donor profile. A failed request never counts as "not a donor".
import type { WorkspaceMode } from "../navigation/workspaceStore";
import type { Address } from "../api/address";

export type DonorSummary = { bloodType?: string; district?: string; province?: string };

export type DonorState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "unregistered" }
  | { status: "registered"; donor: DonorSummary };

/** The answer of GET /donors/status, or null when it could not be loaded. */
export type DonorAnswer = { registered?: boolean; donor?: DonorSummary | null } | null;

/** An answer replaces what was known; a failure keeps it, and only matters when nothing was. */
export function donorAfter(known: DonorState, answer: DonorAnswer): DonorState {
  if (typeof answer?.registered === "boolean") return answer.registered ? { status: "registered", donor: answer.donor ?? {} } : { status: "unregistered" };
  return known.status === "loading" ? { status: "failed" } : known;
}

export type ProfileSection = "identity" | "invitation" | "donorLoading" | "donorFailed" | "request" | "details";

/** The sections above the account rows, in order. */
export function profileSections(mode: WorkspaceMode, donor: DonorState["status"]): ProfileSection[] {
  if (mode === "seeker") return ["request"];
  if (mode !== "donor") return ["details"];
  if (donor === "registered") return ["identity"];
  if (donor === "unregistered") return ["invitation", "details"];
  return [donor === "failed" ? "donorFailed" : "donorLoading"];
}

export const showsDonorBadge = (mode: WorkspaceMode, donor: DonorState["status"]) => mode === "donor" && donor === "registered";

/** `undefined`: not loaded yet. `null`: could not be loaded. */
export type SavedAddresses = Address[] | null | undefined;

export const primaryAddress = (list: SavedAddresses): Address | null => list?.find((a) => a.isPrimary) ?? list?.[0] ?? null;

/** "House 12, Main Bazaar, Renala Khurd", without saying the city twice. `cityName`: the city in the person's language. */
export function addressText(a: Pick<Address, "addressLine" | "city">, cityName = a.city, isRTL = false): string {
  const line = (a.addressLine ?? "").trim();
  const names = [a.city, cityName].map((c) => (c ?? "").trim()).filter(Boolean);
  if (line && names.some((c) => line.toLowerCase().includes(c.toLowerCase()))) return line;
  return [line, names.at(-1)].filter(Boolean).join(isRTL ? "، " : ", ");
}
