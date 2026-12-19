// Shared typography tokens — the single source of truth for text size, line
// height and font family across the whole app (seeker + donor home, Profile,
// Edit Profile, Our Heroes, Directories, listings, organization
// registration, chat, requests and every other inner screen).
//
// FONT STRATEGY
//   Plus Jakarta Sans (UI / body) + Sora (headings h1-h3, numerals, chips).
//   Both are SIL OFL licensed @expo-google-fonts packages with static TTFs that
//   expo-font loads on iOS and Android. To change families later, edit ONLY
//   `fontFamily` below + `fontAssets` / `F` in ./fonts.ts - every screen
//   follows because screens read these tokens, not font names.
//
// WHY THERE IS NO `fontWeight` HERE
//   With a custom font family, weight is chosen by the *family file*
//   (PlusJakartaSans_600SemiBold ...). Setting `fontWeight` on top of it makes
//   Android synthesise a second, heavier "fake bold" and iOS may ignore it.
//   So weight is expressed through `fontFamily` only.
//
// WHY THERE IS NO `letterSpacing` HERE
//   Positive letter-spacing breaks the cursive joining of Urdu/Arabic script.
//   Latin-only decorative tracking can still be added at a call site.
import { F } from "./fonts";

export type FontWeightName = "regular" | "medium" | "semibold" | "bold";
export type FontFamilyKind = "sans" | "mono" | "display";

// The one place that maps (family kind, weight) -> the loaded font name.
// "mono" (Sora 400/500/600) is for numerals / chips; "bold" maps to semibold there.
// "display" (Sora 500/600/700) is the heading face: h1-h3 use it automatically.
export const fontFamily = {
  sans: {
    regular: F.sans,
    medium: F.sansMed,
    semibold: F.sansSemi,
    bold: F.sansBold,
  },
  mono: {
    regular: F.mono,
    medium: F.monoMed,
    semibold: F.monoSemi,
    bold: F.monoSemi,
  },
  display: {
    regular: F.display,
    medium: F.display,
    semibold: F.displaySemi,
    bold: F.displayBold,
  },
} as const;

// Headings (h1-h3) use the display face unless a caller explicitly asks for another kind.
const HEADING_ROLES: readonly TypeRole[] = ["h1", "h2", "h3"];
const kindFor = (role: TypeRole, kind: FontFamilyKind): FontFamilyKind =>
  kind === "sans" && HEADING_ROLES.includes(role) ? "display" : kind;

// Convenience for call sites that only need a sans family name for a weight
// (e.g. `fontFamily: sansWeight("semibold")`).
export const sansWeight = (w: FontWeightName) => fontFamily.sans[w];

// Semantic roles. h1-h4, bodyLarge, body, bodySmall, caption and buttonText are
// the public scale; `label` and `button` are older names kept because many call
// sites use them (`button` === `buttonText`).
export type TypeRole =
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "bodyLarge"
  | "body"
  | "bodySmall"
  | "caption"
  | "label"
  | "button"
  | "buttonText";

type Spec = { fontSize: number; lineHeight: number; weight: FontWeightName };

// size/line-height pairs are exactly the approved spec.
export const typeScale: Record<TypeRole, Spec> = {
  h1: { fontSize: 28, lineHeight: 36, weight: "bold" },
  h2: { fontSize: 22, lineHeight: 28, weight: "semibold" },
  h3: { fontSize: 18, lineHeight: 24, weight: "semibold" },
  h4: { fontSize: 16, lineHeight: 22, weight: "semibold" },
  bodyLarge: { fontSize: 16, lineHeight: 24, weight: "medium" },
  body: { fontSize: 14, lineHeight: 20, weight: "regular" },
  bodySmall: { fontSize: 12, lineHeight: 16, weight: "regular" },
  caption: { fontSize: 12, lineHeight: 16, weight: "medium" },
  label: { fontSize: 13, lineHeight: 18, weight: "medium" },
  button: { fontSize: 15, lineHeight: 20, weight: "semibold" },
  buttonText: { fontSize: 15, lineHeight: 20, weight: "semibold" },
};

// Full style for a role: family + size + line height. Pass a weight to keep a
// deliberate emphasis (e.g. a semibold row title at body size); omit it to get
// the role's default weight from the spec.
export function textStyle(
  role: TypeRole,
  weight?: FontWeightName,
  kind: FontFamilyKind = "sans"
) {
  const s = typeScale[role];
  return {
    fontFamily: fontFamily[kindFor(role, kind)][weight ?? s.weight],
    fontSize: s.fontSize,
    lineHeight: s.lineHeight,
  };
}

// Size + line height only. Used where the family is deliberately supplied
// elsewhere (a computed / conditional weight) so we never override it.
export function textScale(role: TypeRole) {
  const s = typeScale[role];
  return { fontSize: s.fontSize, lineHeight: s.lineHeight };
}

// Size only (no explicit line height). For <TextInput>: a fixed lineHeight on
// a single-line TextInput pushes the text/placeholder out of vertical centre
// on iOS, so inputs take the token size and let the platform centre the line.
export function inputScale(role: TypeRole) {
  return { fontSize: typeScale[role].fontSize };
}

// Family + size, still without a line height. For <TextInput> that needs an
// explicit (non-default) weight.
export function inputStyle(
  role: TypeRole,
  weight?: FontWeightName,
  kind: FontFamilyKind = "sans"
) {
  const s = typeScale[role];
  return { fontFamily: fontFamily[kindFor(role, kind)][weight ?? s.weight], fontSize: s.fontSize };
}

// Ready-made styles for every role at its default weight. Handy for
// `style={[typography.h2, { color }]}` in new code.
export const typography = {
  h1: textStyle("h1"),
  h2: textStyle("h2"),
  h3: textStyle("h3"),
  h4: textStyle("h4"),
  bodyLarge: textStyle("bodyLarge"),
  body: textStyle("body"),
  bodySmall: textStyle("bodySmall"),
  caption: textStyle("caption"),
  label: textStyle("label"),
  button: textStyle("button"),
  buttonText: textStyle("buttonText"),
} as const;

// Urdu (Nastaliq/Naskh) glyphs have tall ascenders and deep descenders and
// clip when the line box is as tight as Latin text. <AppText> applies this
// factor automatically; hand-written Text can use `urduLineHeight()`.
export const URDU_LINE_HEIGHT_FACTOR = 1.3;
export const urduLineHeight = (lineHeight: number, isUrdu: boolean) =>
  isUrdu ? Math.round(lineHeight * URDU_LINE_HEIGHT_FACTOR) : lineHeight;

// Accessibility: respect the user's OS font-size setting, but cap how far a
// single label can grow so fixed-height controls (tab bar, chips, buttons) do
// not break at the largest accessibility sizes.
export const MAX_FONT_SCALE = 1.3;
