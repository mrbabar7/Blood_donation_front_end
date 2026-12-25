// First-visit guidance: where a tip goes and which screens were already guided. Pure,
// so tests run it in Node.

export type CoachRect = { x: number; y: number; width: number; height: number };

const PREFIX = "@blood-donation/coach/";
/** Kept per installation: signing out, in or as someone else does not bring it back. */
export const coachKey = (screen: string) => `${PREFIX}${screen}`;

/** True when the screen was guided on this phone. Earlier versions kept one key per user under the same name. */
export const wasGuided = (keys: readonly string[], screen: string) => keys.some((k) => k === coachKey(screen) || k.startsWith(`${coachKey(screen)}/`));

const EDGE = 16;
const GAP = 14;
/** Kept free at the top (status bar) and bottom (gesture bar) of the window. */
const TOP = 40;
const BOTTOM = 32;

/** The part of a control that is lit: with a margin, inside the window, and never so tall that no tip fits. */
export function spotlight(r: CoachRect, width: number, height: number): CoachRect | null {
  const pad = 6;
  const x = Math.max(4, r.x - pad);
  const y = Math.max(4, r.y - pad);
  const right = Math.min(width - 4, r.x + r.width + pad);
  const bottom = Math.min(height - 4, r.y + r.height + pad, y + height * 0.45);
  return right - x < 12 || bottom - y < 12 ? null : { x, y, width: right - x, height: bottom - y };
}

/** Where the tip goes: under the control, or over it when there is no room. It never covers the control. */
export function placeTip(spot: CoachRect | null, tipHeight: number, height: number): { top: number; side: "below" | "above" | "none" } {
  if (!spot) return { top: Math.max(TOP, height - BOTTOM - 100 - tipHeight), side: "none" };
  const below = spot.y + spot.height + GAP;
  if (below + tipHeight <= height - BOTTOM) return { top: below, side: "below" };
  const above = spot.y - GAP - tipHeight;
  if (above >= TOP) return { top: above, side: "above" };
  // Large text on a small phone: the side with more room, kept inside the window
  return spot.y > height - (spot.y + spot.height) ? { top: Math.max(EDGE, above), side: "above" } : { top: Math.min(below, height - EDGE - tipHeight), side: "below" };
}

/** How far to scroll so that a control below (or above) the visible part comes into view; 0 when it already is. */
export function scrollBy(r: CoachRect, height: number): number {
  const top = 110;
  const bottom = height - 190; // the tab bar, the dock and room for the tip
  const fits = r.y >= top && r.y + Math.min(r.height, height * 0.4) <= bottom;
  return fits ? 0 : r.y - Math.max(top, height * 0.25);
}
