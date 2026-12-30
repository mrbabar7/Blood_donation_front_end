// First-visit guidance: where a tip goes and which steps were already shown. Pure,
// so tests run it in Node.

export type CoachRect = { x: number; y: number; width: number; height: number };
/** The window the guidance is drawn in, and the part of it that no system bar covers. */
export type CoachArea = { width: number; height: number; top: number; bottom: number };

const PREFIX = "@blood-donation/coach/";
/** Kept per installation: signing out, in or as someone else does not bring it back. */
export const coachKey = (screen: string, step?: string) => `${PREFIX}${screen}${step ? `#${step}` : ""}`;

/** The steps of a screen seen on this phone. Earlier versions kept one key for the whole screen, some of them per user. */
export const guidedSteps = (keys: readonly string[], screen: string, steps: readonly string[]): string[] =>
  keys.some((k) => k === coachKey(screen) || k.startsWith(`${coachKey(screen)}/`)) ? [...steps] : steps.filter((s) => keys.includes(coachKey(screen, s)));

const GAP = 14;
const MARGIN = 12;

export const coachArea = (width: number, height: number, insets: { top: number; bottom: number }): CoachArea => ({ width, height, top: insets.top, bottom: height - insets.bottom });

/** Under a pixel or so is the same place. */
export const sameRect = (a: CoachRect, b: CoachRect) => (["x", "y", "width", "height"] as const).every((k) => Math.abs(a[k] - b[k]) < 1.5);

/** The part of a control that is lit: with a margin, clear of the system bars, and never so tall that no tip fits.
 *  Null when too little of it is on the screen to point at. */
export function spotlight(r: CoachRect, area: CoachArea): CoachRect | null {
  const pad = 6;
  const x = Math.max(4, r.x - pad);
  const y = Math.max(area.top + 4, r.y - pad);
  const right = Math.min(area.width - 4, r.x + r.width + pad);
  const bottom = Math.min(area.bottom - 4, r.y + r.height + pad, y + (area.bottom - area.top) * 0.45);
  return right - x < 12 || bottom - y < 12 ? null : { x, y, width: right - x, height: bottom - y };
}

/** Where the tip goes: under the control, or over it when there is no room. It never covers the control. */
export function placeTip(spot: CoachRect | null, tipHeight: number, area: CoachArea): { top: number; side: "below" | "above" } {
  const first = area.top + MARGIN;
  const last = Math.max(first, area.bottom - MARGIN - tipHeight);
  if (!spot) return { top: last, side: "below" };
  const below = spot.y + spot.height + GAP;
  if (below <= last) return { top: below, side: "below" };
  const above = spot.y - GAP - tipHeight;
  if (above >= first) return { top: above, side: "above" };
  // Large text on a small phone: the side with more room, kept inside the window
  return spot.y - area.top > area.bottom - (spot.y + spot.height) ? { top: first, side: "above" } : { top: last, side: "below" };
}

/** How far to scroll so that a control below (or above) the visible part comes into view; 0 when it already is. */
export function scrollBy(r: CoachRect, area: CoachArea): number {
  const top = area.top + 72; // the page's header
  const bottom = area.bottom - 150; // the tab bar, the dock and room for the tip
  const fits = r.y >= top && r.y + Math.min(r.height, area.height * 0.4) <= bottom;
  return fits ? 0 : r.y - Math.max(top, area.height * 0.25);
}
