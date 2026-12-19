import React from "react";
import { StyleProp, TextStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import MaterialSymbol from "./MaterialSymbol";
import { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { useDesign } from "../theme/redesign";
import {
  iconColors,
  IconSizeName,
  IconTone,
  resolveIconSize,
} from "../theme/iconTokens";

// ONE icon API for the whole app.
//
// Library audit (why two glyph sources sit behind one component):
//   * Material Symbols Outlined — 79 glyphs extracted from the approved
//     design PDF as SVG paths (tab bar, home screens, status banners). Closest
//     to the 2px outline spec, but only covers those 79 glyphs.
//   * Ionicons (@expo/vector-icons, already installed) — full glyph coverage,
//     typed names (`keyof typeof Ionicons.glyphMap`) are passed around as props
//     by Button / StatTile / AppModal / BadgePill / guest screens, so it
//     cannot be dropped without breaking those APIs.
// Rather than adding a third library or hand-drawing ~60 missing paths, every
// call site now goes through <Icon>, which gives both sources identical size
// tokens and semantic colours. A glyph can later move from Ionicons to
// Material Symbols by changing `name="x"` to `symbol="y"` — nothing else.
//
//   <Icon name="call-outline" />                       // Ionicons glyph
//   <Icon symbol="home" tone="active" size="large" />  // Material Symbol
//
// `tone` picks a semantic colour; `color` overrides it (used for status colours
// that carry meaning, e.g. a red emergency icon or an amber warning).
type Props = {
  name?: keyof typeof Ionicons.glyphMap;
  symbol?: MaterialSymbolName;
  size?: IconSizeName | number;
  tone?: IconTone;
  color?: string;
  style?: StyleProp<TextStyle>;
  slash?: boolean;
};

export function useIconColor(tone: IconTone = "primary"): string {
  const d = useDesign();
  const base = d.dark ? iconColors.dark : iconColors.light;
  switch (tone) {
    case "secondary":
      return base.secondary;
    case "active":
      return base.active;
    case "white":
      return base.white;
    case "danger":
      return d.red;
    case "warning":
      return d.warnIcon;
    case "success":
      return d.okIcon;
    case "info":
      return d.infoIcon;
    default:
      return base.primary;
  }
}

export default function Icon({ name, symbol, size, tone = "primary", color, style, slash }: Props) {
  const toneColor = useIconColor(tone);
  const px = resolveIconSize(size);
  const fill = color ?? toneColor;
  if (symbol) {
    return <MaterialSymbol name={symbol} size={px} color={fill} slash={slash} />;
  }
  if (name) {
    return <Ionicons name={name} size={px} color={fill} style={style} />;
  }
  return null;
}
