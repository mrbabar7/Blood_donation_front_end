// Shared "3D" styling: soft layered shadows for cards and a darker bottom ledge
// for filled buttons that sinks when pressed. Everything is plain React Native
// style (no new dependency), and only reads colours that useDesign() already has,
// so light/dark mode keep working.
import { Platform, ViewStyle } from "react-native";

/** Darken a #RRGGBB colour by `amt` (0..1). Non-hex input is returned unchanged. */
export function shade(hex: string, amt: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - amt))));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}

/** Card elevation: iOS shadow + Android elevation. Dark mode uses a stronger, tighter shadow. */
export function cardDepth(dark: boolean, level: 1 | 2 | 3 = 2): ViewStyle {
  // New design: soft, wide, teal-tinted shadow in light mode (mint canvas), deep black in dark mode.
  const o = dark ? 0.5 : 0.07 + level * 0.025;
  return Platform.select<ViewStyle>({
    ios: { shadowColor: dark ? "#000" : "#0C3B33", shadowOpacity: o, shadowRadius: 8 + level * 5, shadowOffset: { width: 0, height: 3 + level * 3 } },
    default: { elevation: 1 + level * 2, shadowColor: dark ? "#000" : "#0C3B33" },
  })!;
}

/**
 * Filled button depth. The old dark bottom "ledge" (borderBottomWidth +
 * darker borderBottomColor) has been removed on purpose: buttons are now clean,
 * fully curved faces with no border. Only a soft, brand-tinted shadow is kept
 * for lift, and `pressed` gives a subtle scale for tap feedback.
 * `_ledge` is kept so existing call sites (buttonDepth(bg, pressed, 4)) keep compiling.
 */
export function buttonDepth(bg: string, pressed: boolean, _ledge = 4): ViewStyle {
  return {
    transform: [{ scale: pressed ? 0.98 : 1 }],
    ...Platform.select<ViewStyle>({
      ios: { shadowColor: bg, shadowOpacity: pressed ? 0.1 : 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
      default: { elevation: pressed ? 1 : 5, shadowColor: bg },
    })!,
  };
}
