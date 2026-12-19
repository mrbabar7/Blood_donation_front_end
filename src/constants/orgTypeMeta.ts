import { Ionicons } from "@expo/vector-icons";
import { palette } from "../theme/tokens";
import { OrgType } from "../api/directory";

// Single source of truth for "what a directory type looks like" — icon +
// gradient. directories.tsx (landing cards) and directory/[type].tsx (list
// header/entry cards) both read from here so a color/icon never drifts out
// of sync between the two screens again.
export const orgTypeMeta: Record<
  OrgType,
  { icon: keyof typeof Ionicons.glyphMap; gradient: readonly [string, string]; color: string }
> = {
  bloodbanks: { icon: "water", gradient: [palette.coral, palette.coralLight], color: palette.coral },
  hospitals: { icon: "medkit", gradient: [palette.teal, palette.tealDark], color: palette.teal },
  ambulances: { icon: "car-sport", gradient: [palette.amber, palette.amberLight], color: palette.amber },
  ngos: { icon: "people", gradient: [palette.indigo, palette.indigoLight], color: palette.indigo },
};
