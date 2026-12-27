// Room for the name above an input, and for its hint or error below.
const ABOVE = 40;
const BELOW = 56;

/**
 * Where a page scrolls to so that an input is seen whole between the top of the page and the
 * keyboard, or null when it already is. A tall input keeps its first lines in view.
 */
export function scrollToShow({ offset, top, height, y, tall }: { offset: number; top: number; height: number; y: number; tall: number }): number | null {
  const above = y - ABOVE - top;
  const below = y + tall + BELOW - (top + height);
  if (above >= 0 && below <= 0) return null;
  const move = above < 0 ? above : Math.min(below, above);
  return Math.abs(move) < 1 ? null : Math.max(0, Math.round(offset + move));
}
