// Who can find a donor, read from the donor record (tests/settingsStage2.test.mjs).
export type Visibility = "nearby" | "city" | "hidden";
export type DonorPrivacy = { visibility: Visibility; exactDistance: boolean };

type DonorRecord = { visibilityScope?: string; appearsInPublicSearch?: boolean; showExactDistance?: boolean };

/** Same rules as the server's search: an older record without a choice is found in its city. */
export const privacyOf = (donor: DonorRecord): DonorPrivacy => ({
  visibility: donor.appearsInPublicSearch === false || donor.visibilityScope === "hidden" ? "hidden" : donor.visibilityScope === "nearby" ? "nearby" : "city",
  exactDistance: donor.showExactDistance !== false,
});

export const visibilityUpdate = (visibility: Visibility) => ({ visibilityScope: visibility, appearsInPublicSearch: visibility !== "hidden" });
