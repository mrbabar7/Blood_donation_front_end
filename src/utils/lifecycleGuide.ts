// "How requests work" guide content order (board 23, UI/UX J.2) and the
// once-only opening from the first request sent or received. Pure apart from
// the storage helper; no React imports so it can be unit tested.
export type GuideScreen = { side: "seeker" | "donor"; titleKey: string; bodyKey: string; icon: string };

export const GUIDE_SCREENS: GuideScreen[] = [
  { side: "seeker", titleKey: "lc2Guide1Title", bodyKey: "lc2Guide1Body", icon: "search-outline" },
  { side: "seeker", titleKey: "lc2Guide2Title", bodyKey: "lc2Guide2Body", icon: "git-branch-outline" },
  { side: "seeker", titleKey: "lc2Guide3Title", bodyKey: "lc2Guide3Body", icon: "swap-horizontal-outline" },
  { side: "seeker", titleKey: "lc2Guide4Title", bodyKey: "lc2Guide4Body", icon: "time-outline" },
  { side: "seeker", titleKey: "lc2Guide5Title", bodyKey: "lc2Guide5Body", icon: "layers-outline" },
  { side: "seeker", titleKey: "lc2Guide6Title", bodyKey: "lc2Guide6Body", icon: "calendar-outline" },
  { side: "donor", titleKey: "lc2Guide7Title", bodyKey: "lc2Guide7Body", icon: "hand-left-outline" },
  { side: "donor", titleKey: "lc2Guide8Title", bodyKey: "lc2Guide8Body", icon: "checkmark-done-outline" },
];

/** Index to open at: an explicit 1-based screen wins, else the first screen of the side. */
export function guideStart(side?: string | null, screen?: string | null): number {
  const n = Number(screen);
  if (Number.isInteger(n) && n >= 1 && n <= GUIDE_SCREENS.length) return n - 1;
  const i = GUIDE_SCREENS.findIndex((s) => s.side === side);
  return i < 0 ? 0 : i;
}

export const guideSeenKey = (userId: string | null | undefined) => `@blood-donation/lc-guide-seen/${userId ?? "guest"}`;

/** The guide screen a card's Help opens at (UI/UX E: "guide 23 at the relevant screen"). 1-based. */
export function guideScreenFor(role: "seeker" | "donor", stage: string | null, final: boolean): number {
  if (final || stage === "donation_started" || stage === "needs_attention") return 8;
  if (role === "donor") return 7;
  return stage === "pending" ? 4 : 3;
}
