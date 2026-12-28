import React from "react";
import { View } from "react-native";
import AppText from "./AppText";
import { SmallButton } from "./DesignKit";
import UserAvatar from "./UserAvatar";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";

/** A blocked person or organization, with Unblock. */
export default function BlockedRow({ name, detail, busy, disabled, last, onUnblock }: { name: string; detail?: string | null; busy: boolean; disabled: boolean; last: boolean; onUnblock: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 12, minHeight: 66, paddingVertical: 11, paddingHorizontal: 14, borderBottomColor: d.divider, borderBottomWidth: last ? 0 : 1 }}>
      <UserAvatar name={name} size={42} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="button" numberOfLines={2} style={{ color: d.ink, textAlign: align }}>{name}</AppText>
        {!!detail && <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{detail}</AppText>}
      </View>
      <SmallButton label={t("unblockWord")} variant="outline" ink height={44} loading={busy} disabled={disabled} style={{ borderRadius: 30 }} onPress={onUnblock} />
    </View>
  );
}
