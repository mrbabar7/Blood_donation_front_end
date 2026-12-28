// What the side drawer lists and says in each mode (tests/settingsStage2.test.mjs).
export type DrawerMode = "seeker" | "donor" | "services" | null;

/** Other Services has its own home; the other pages are the same. */
export const homeOf = (mode: DrawerMode) => (mode === "services" ? "/(tabs)/services" : "/(tabs)/home");

/** The donor card belongs to Donor mode, and only once the person is registered. */
export const showsDonorCard = (mode: DrawerMode, registered: boolean) => mode === "donor" && registered;

export const isOpenPage = (to: string, pathname: string) => pathname === to.replace("/(tabs)", "");

/** The line under the name: the mode, and the donor's group and city only on the donor side. */
export function drawerSubtitle(mode: DrawerMode, modeName: string, donor: { bloodType?: string; district?: string } | null): string {
  return [modeName, ...(mode === "donor" ? [donor?.bloodType && `\u2066${donor.bloodType}\u2069`, donor?.district] : [])].filter(Boolean).join(" · ");
}
