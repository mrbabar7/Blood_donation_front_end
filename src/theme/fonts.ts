import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { Sora_500Medium, Sora_600SemiBold, Sora_700Bold, Sora_800ExtraBold } from "@expo-google-fonts/sora";

// App typefaces (both SIL OFL, shipped as static TTFs through @expo-google-fonts):
//   * Plus Jakarta Sans - UI / body text. A modern geometric sans with open, friendly
//     shapes and excellent small-size legibility.
//   * Sora - headings (h1-h3 via typography.ts), numerals, blood-group chips and small
//     "technical" labels. A wider, confident display face that gives titles a premium feel.
// Loaded once in app/_layout.tsx via expo-font's useFonts.
//
// The token names below (F.sans*, F.mono*) are kept on purpose: ~50 call sites read them, so
// swapping the families here restyles the whole app without touching any screen. "mono" now
// means "Sora, for numerals/labels" (it is not a monospaced face any more).
export const fontAssets = {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  Sora_500Medium,
  Sora_600SemiBold,
  Sora_700Bold,
  Sora_800ExtraBold,
};

// Display face = Sora (headings, numerals, chips, labels): wide, geometric and distinctive, so titles
// and numbers stand out. Body text stays Plus Jakarta Sans for small-size legibility.
export const F = {
  sans: "PlusJakartaSans_400Regular",
  sansMed: "PlusJakartaSans_500Medium",
  sansSemi: "PlusJakartaSans_600SemiBold",
  sansBold: "PlusJakartaSans_700Bold",
  sansXBold: "PlusJakartaSans_800ExtraBold",
  mono: "Sora_500Medium",
  monoMed: "Sora_600SemiBold",
  monoSemi: "Sora_700Bold",
  display: "Sora_700Bold",
  displaySemi: "Sora_700Bold",
  displayBold: "Sora_800ExtraBold",
} as const;
