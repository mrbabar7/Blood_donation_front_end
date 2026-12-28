/**
 * How much of a view the open keyboard covers: `bottom` is the view's lower edge and `top` the
 * keyboard's upper edge, both measured from the top of the window. Android may or may not have
 * made the window smaller already, so only what is really covered counts.
 * iOS reports a top of 0 with "Prefer Cross-Fade Transitions"; that isn't a full-screen keyboard.
 */
export function keyboardOverlap(bottom: number, top: number | null): number {
  if (!top || !Number.isFinite(bottom)) return 0;
  return Math.max(0, Math.round(bottom - top));
}
