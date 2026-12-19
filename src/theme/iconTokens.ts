// Shared icon tokens: semantic colours, sizes and stroke.
//
// COLOURS (light mode = the approved values)
//   primary   #0F172A  default icon on a surface
//   secondary #64748B  inactive / supporting icon (4.7:1 on white — passes AA
//                      for graphical objects, unlike the old #7C8894 / #6B7680)
//   active    #0F766E  selected / active icon
//   white     #FFFFFF  icon on a filled (teal / red / dark) surface
//
// The app also ships a dark theme, where #0F172A on a #141819 surface would be
// invisible, so each token has an accessible dark-mode counterpart.
//
// STATUS COLOURS ARE NOT FORCED INTO THESE FOUR. Red (urgent / destructive),
// amber (attention), green (confirmed) and indigo (info) carry meaning, so
// those call sites keep passing a semantic colour (`d.red`, `d.okIcon` ...)
// via <Icon color=...> or tone="danger" | "warning" | "success" | "info".

export const iconColors = {
  light: {
    primary: "#0F172A",
    secondary: "#64748B",
    active: "#0F766E",
    white: "#FFFFFF",
  },
  dark: {
    primary: "#F1F5F9",
    secondary: "#94A3B8",
    active: "#2DD4BF",
    white: "#FFFFFF",
  },
} as const;

export const iconSize = {
  small: 18,
  medium: 22,
  large: 26,
} as const;

export type IconSizeName = keyof typeof iconSize;

// Outline stroke, in px at the 24px icon grid. Material Symbols Outlined
// (weight 400) is drawn at ~2px; Ionicons "-outline" glyphs at ~1.5px. Both
// families are baked glyph outlines (not live strokes), so stroke cannot be
// changed per-icon: the supported way to stay at 1.8–2 is to use the Outlined
// variant of whichever family is rendering, which <Icon> does by default.
export const iconStroke = { min: 1.8, max: 2 } as const;

export type IconTone =
  | "primary"
  | "secondary"
  | "active"
  | "white"
  | "danger"
  | "warning"
  | "success"
  | "info";

export const resolveIconSize = (size: IconSizeName | number | undefined) =>
  typeof size === "number" ? size : iconSize[size ?? "medium"];
