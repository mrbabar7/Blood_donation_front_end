// "How requests work" guide content order (board 23, UI/UX J.2) and the
// once-only opening from the first request sent or received. Pure apart from
// the storage helper; no React imports so it can be unit tested.
export type GuideScreen = { side: "seeker" | "donor"; /** Whom the screen is about (board 23). */ who: "seeker" | "donor" | "both"; titleKey: string; bodyKey: string; icon: string; tint: string; color: string };

export const GUIDE_SCREENS: GuideScreen[] = [
  { side: "seeker", who: "seeker", titleKey: "lc2Guide1Title", bodyKey: "lc2Guide1Body", icon: "search-outline", tint: "#FDE7EA", color: "#B01C35" },
  { side: "seeker", who: "seeker", titleKey: "lc2Guide2Title", bodyKey: "lc2Guide2Body", icon: "git-branch-outline", tint: "#E0F0FF", color: "#1E4E8C" },
  { side: "seeker", who: "both", titleKey: "lc2Guide3Title", bodyKey: "lc2Guide3Body", icon: "swap-horizontal-outline", tint: "#EAE4FD", color: "#4C1D95" },
  { side: "seeker", who: "both", titleKey: "lc2Guide4Title", bodyKey: "lc2Guide4Body", icon: "time-outline", tint: "#FEF0C7", color: "#7C3A00" },
  { side: "seeker", who: "seeker", titleKey: "lc2Guide5Title", bodyKey: "lc2Guide5Body", icon: "layers-outline", tint: "#E3F3EC", color: "#0B5C49" },
  { side: "seeker", who: "seeker", titleKey: "lc2Guide6Title", bodyKey: "lc2Guide6Body", icon: "calendar-outline", tint: "#E0F0FF", color: "#1E4E8C" },
  { side: "donor", who: "donor", titleKey: "lc2Guide7Title", bodyKey: "lc2Guide7Body", icon: "hand-left-outline", tint: "#FDE7EA", color: "#B01C35" },
  { side: "donor", who: "both", titleKey: "lc2Guide8Title", bodyKey: "lc2Guide8Body", icon: "checkmark-done-outline", tint: "#DCFCE7", color: "#166534" },
];

/** Index to open at: an explicit 1-based screen wins, else the first screen of the side. */
export function guideStart(side?: string | null, screen?: string | null): number {
  const n = Number(screen);
  if (Number.isInteger(n) && n >= 1 && n <= GUIDE_SCREENS.length) return n - 1;
  const i = GUIDE_SCREENS.findIndex((s) => s.side === side);
  return i < 0 ? 0 : i;
}

const GUIDE_SEEN = "@blood-donation/lc-guide-seen";
/** Kept per installation, like the rest of the guidance; earlier versions kept one key per user under it. */
export const guideSeenKey = GUIDE_SEEN;
export const guideWasSeen = (keys: readonly string[]) => keys.some((k) => k === GUIDE_SEEN || k.startsWith(`${GUIDE_SEEN}/`));

/** "**Simple:** one unit." in plain and bold parts. */
export const boldParts = (text: string) => text.split("**").map((part, i) => ({ text: part, bold: i % 2 === 1 })).filter((p) => p.text);

/** The guide screen a card's Help opens at (UI/UX E: "guide 23 at the relevant screen"). 1-based. */
export function guideScreenFor(role: "seeker" | "donor", stage: string | null, final: boolean): number {
  if (final || stage === "donation_started" || stage === "needs_attention") return 8;
  if (role === "donor") return 7;
  return stage === "pending" ? 4 : 3;
}
