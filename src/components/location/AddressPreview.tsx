import React from "react";
import { View } from "react-native";
import AppText from "../AppText";
import Icon from "../Icon";
import { useDesign } from "../../theme/redesign";
import { useLanguage } from "../../context/LanguageContext";

/** Pin, address line, then city and province: how an address reads everywhere. */
export default function AddressPreview({ province, city, addressLine }: { province: string; city: string; addressLine?: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const area = [city, province].filter(Boolean).join(isRTL ? "، " : ", ");
  return (
    <View testID="loc-preview" style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 10, backgroundColor: d.tealTint, borderRadius: 14, padding: 12 }}>
      <Icon symbol="locationOn" size={20} color={d.teal} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{addressLine || area}</AppText>
        {addressLine ? <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{area}</AppText> : null}
      </View>
    </View>
  );
}
