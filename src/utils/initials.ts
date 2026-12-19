// Deterministic initials + colour for name-only avatars (no image request).
// Pure (no React / RN imports) so it runs under plain Node in tests/initials.test.ts.

// Combining marks / joiners that must stay attached to the letter before them
// (Urdu / Arabic harakat, Devanagari-style marks, variation selectors, ZWJ/ZWNJ).
const COMBINING = /^[\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u0900-\u0903\u093A-\u094F\u200C\u200D\uFE00-\uFE0F]/;
// A "letter-ish" first character: any letter or digit in any script. Leading punctuation,
// quotes, brackets and emoji are skipped so "(Ali)" -> "A".
const LETTERISH = /[0-9A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u0900-\u097F\uFB50-\uFDFF\uFE70-\uFEFF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

function firstGrapheme(word: string): string {
  const chars = Array.from(word); // code points, so astral characters are not split
  let i = 0;
  while (i < chars.length && !LETTERISH.test(chars[i])) i++;
  if (i >= chars.length) return "";
  let out = chars[i];
  for (let j = i + 1; j < chars.length && COMBINING.test(chars[j]); j++) out += chars[j];
  return out.toLocaleUpperCase(); // no-op for scripts without case (Urdu, CJK)
}

/**
 * "Ali Khan" -> "AK", "Ali" -> "A", "ali bin  asif" -> "AA" (first + last word),
 * "علی خان" -> "عخ", "" / "   " / null -> "?".
 */
export function getInitials(name?: string | null): string {
  const words = String(name ?? "")
    .split(/[\s\u00A0\u200B]+/)
    .map(firstGrapheme)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0];
  return words[0] + words[words.length - 1];
}

// Soft tints that sit with the red/white brand; picked by a stable hash of the name so the same
// donor always gets the same colour on every device and render.
export const AVATAR_TINTS: ReadonlyArray<{ bg: string; fg: string }> = [
  { bg: "#FBD5D9", fg: "#122C28" }, // soft pink
  { bg: "#D6DEFB", fg: "#122C28" }, // soft blue
  { bg: "#C9EBDD", fg: "#122C28" }, // soft mint
  { bg: "#FCE6C2", fg: "#122C28" }, // soft amber
  { bg: "#E2DBF7", fg: "#122C28" }, // soft lilac
  { bg: "#CDEDEA", fg: "#122C28" }, // soft teal
];

export function avatarTintIndex(name?: string | null): number {
  const s = String(name ?? "").trim().toLocaleLowerCase();
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h) % AVATAR_TINTS.length;
}
