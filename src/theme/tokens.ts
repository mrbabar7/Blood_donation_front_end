// Design tokens — restyled to match the "restrained clinical" enterprise
// redesign PDF: deeper teal for trust, indigo for structure/network, red
// reserved strictly for blood/urgency, green for confirmed states, amber for
// attention. Bordered surfaces replace floating shadow cards throughout, and
// status is always carried by icon + label, never colour alone (see
// BadgePill's `icon` prop and StatTile).
//
// Property names are unchanged from before on purpose — every screen already
// reads colours through `theme.primary` / `theme.accent` / `palette.teal`
// etc., so swapping the hex values here re-skins the entire app without
// touching call sites or app logic.

import { textStyle } from "./typography";

export const palette = {
  teal: "#0A7A66", // new design: primary teal (button face / links)
  tealDark: "#075A4B",
  tealLight: "#5FD2AC",
  indigo: "#37468C", // Indigo 700 — structure / network
  indigoLight: "#6572AD",
  coral: "#D12B45", // new design: rose-red for blood / urgency
  coralLight: "#F2788A",
  amber: "#9A6207", // Amber 700 — attention / warnings
  amberLight: "#C08B3A",
  white: "#FFFFFF",
  black: "#000000",
};

export const lightTheme = {
  mode: "light" as const,
  bg: "#F1FAF7", // Mint canvas (new design)
  surface: "#FFFFFF",
  surfaceAlt: "#E6F4EF",
  border: "#D3DEDA",
  textPrimary: "#122C28", // Ink (deep teal-black)
  textSecondary: "#546966",
  textInverse: "#FFFFFF",
  primary: palette.teal,
  primaryDark: palette.tealDark,
  secondary: palette.indigo,
  accent: palette.coral,
  attention: palette.amber,
  success: "#14764E", // Green 700 — confirmed
  gradientHero: [palette.indigo, palette.teal] as const,
  gradientSplash: [palette.tealDark, palette.teal] as const,
  gradientEmergency: ["#101418", "#3A1210"] as const,
  tabBarBg: "#FFFFFF",
  glow: "#D3F4ED", // soft mint glow at the top of every screen
  buttonTop: "#0D8772", // primary button face gradient (top)
  buttonBottom: "#0B806B", // primary button face gradient (bottom)
  buttonEdge: "#003B31", // primary button 3D bottom edge
  logoTop: "#2EC4AA",
  logoBottom: "#1EA891",
};

export const darkTheme = {
  mode: "dark" as const,
  bg: "#06100F",
  surface: "#141D1C",
  surfaceAlt: "#192221",
  border: "#3A4644",
  textPrimary: "#F0F8F7",
  textSecondary: "#AAC0BF",
  textInverse: "#06100F",
  primary: palette.tealLight,
  primaryDark: palette.teal,
  secondary: palette.indigoLight,
  accent: palette.coralLight,
  attention: palette.amberLight,
  success: "#4CC38A",
  gradientHero: [palette.indigo, palette.teal] as const,
  gradientSplash: [palette.tealDark, palette.teal] as const,
  gradientEmergency: ["#06100F", "#2A0C0A"] as const,
  tabBarBg: "#141D1C",
  glow: "#0B2B26",
  buttonTop: "#0C8672",
  buttonBottom: "#0B806A",
  buttonEdge: "#004535",
  logoTop: "#2EC3AF",
  logoBottom: "#1EA891",
};

export type Theme = typeof lightTheme;

// Slightly tighter radii than before — the PDF's bordered blocks read as
// crisper / more clinical than the old soft "app-y" corners.
export const radii = { sm: 8, md: 14, lg: 20, xl: 26, pill: 999 };

/**
 * Single source of truth for the corner radius of every primary / secondary
 * action button (Login, Sign up, Continue as…, Save address, Apply, Request
 * blood, …). Fully curved, pill-shaped look. Change it here and every button
 * that uses it follows. (React Native clamps a radius larger than half the
 * button height, so short buttons simply become perfect pills.)
 */
export const BUTTON_RADIUS = 30;

export const spacing = (n: number) => n * 4;

// Typography now comes from the shared tokens in ./typography.ts (one source of
// truth for the whole app). The original key names are kept so every existing
// `typography.h1 / bodyBold / caption ...` call site keeps working, but they
// now resolve to the approved scale + Plus Jakarta Sans / Sora families instead of system-font
// + fontWeight values. `bodyBold` and `caption` are aliases of the shared
// body (semibold) and bodySmall (medium) styles.
export const typography = {
  h1: textStyle("h1"),
  h2: textStyle("h2"),
  h3: textStyle("h3"),
  h4: textStyle("h4"),
  bodyLarge: textStyle("bodyLarge"),
  body: textStyle("body"),
  bodyBold: textStyle("body", "semibold"),
  bodySmall: textStyle("bodySmall"),
  caption: textStyle("caption"),
  label: textStyle("label"),
  button: textStyle("button"),
  buttonText: textStyle("buttonText"),
};

// Bordered-surface design: cards/tiles no longer float on a drop shadow in
// light mode (see Card.tsx / StatTile.tsx), so `card` is now near-flat and
// exists mainly so any remaining call site doesn't crash. `button` keeps a
// small amount of lift since the PDF's filled CTAs still read as raised.
export const shadow = {
  card: {
    shadowColor: "#0B1220",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 0,
  },
  button: {
    shadowColor: "#0B1220",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
};

export const bloodGroups = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
