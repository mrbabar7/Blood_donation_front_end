import React from "react";
import { View, Text, StyleProp, ViewStyle } from "react-native";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { AVATAR_TINTS, avatarTintIndex, getInitials } from "../utils/initials";

/**
 * Name-only avatar: initials on a deterministic tint. Never requests an image, so list rows
 * (Seeker Home donors, Guided Search results) stay light. Use UserAvatar where a photo belongs
 * (profiles, chat, headers).
 */
function InitialsAvatar({
  name,
  size = 40,
  fontSize,
  style,
}: {
  name?: string | null;
  size?: number;
  fontSize?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const d = useDesign();
  const tint = AVATAR_TINTS[avatarTintIndex(name)];
  const initials = getInitials(name);
  const fs = fontSize ?? Math.max(10, Math.round(size * (initials.length > 1 ? 0.34 : 0.42)));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={String(name ?? "").trim() || undefined}
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: d.dark ? tint.bg + "40" : tint.bg,
        },
        style,
      ]}
    >
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={{
          fontFamily: F.sansSemi,
          fontSize: fs,
          lineHeight: Math.round(fs * 1.3),
          color: d.dark ? tint.bg : tint.fg,
          includeFontPadding: false,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

export default React.memo(InitialsAvatar);
