import React from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import { MethodCard } from "./location/LocationFields";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useDonorTypeText } from "../i18n/donorTypeStrings";

export type DonorTypeValue = {
  donorType: "VOLUNTARY" | "COMPENSATION";
  compensationRange: string | null;
};
const RANGES = ["500", "1000", "1500", "2000"]; // maximum 2000, fixed choices only (no free text)

/** Under the question `donorTypeQuestion`, which the page shows as its heading. */
export default function DonorTypePicker({ value, onChange }: { value: DonorTypeValue; onChange: (v: DonorTypeValue) => void }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const t = useDonorTypeText();
  const align = isRTL ? "right" : "left";
  const travel = value.donorType === "COMPENSATION";
  return (
    <View style={{ gap: 10 }}>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        <MethodCard testID="donor-voluntary" icon="heart-outline" title={t("donorTypeVoluntary")} sub={t("donorTypeVoluntaryHint")} selected={!travel} onPress={() => onChange({ donorType: "VOLUNTARY", compensationRange: null })} />
        <MethodCard testID="donor-travel" icon="car-outline" title={t("donorTypeCompensation")} selected={travel} onPress={() => onChange({ donorType: "COMPENSATION", compensationRange: value.compensationRange })} />
      </View>
      {travel && (
        <View style={{ gap: 8 }}>
          <AppText variant="label" weight="semibold" style={{ color: d.ink, textAlign: align }}>{`${t("expectedCompensation")} (${t("optional")})`}</AppText>
          <View accessibilityRole="radiogroup" style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", gap: 8 }}>
            {RANGES.map((r) => {
              const on = value.compensationRange === r;
              return (
                <Pressable
                  key={r}
                  testID={`donor-range-${r}`}
                  onPress={() => onChange({ donorType: "COMPENSATION", compensationRange: on ? null : r })}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, selected: on }}
                  style={({ pressed }) => ({ minHeight: 44, minWidth: 68, borderRadius: 22, borderWidth: 1, borderColor: on ? d.teal : d.border, backgroundColor: on ? d.teal : d.surface, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}
                >
                  <AppText variant="body" weight="semibold" style={{ color: on ? d.onTeal : d.ink }}>{r}</AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{t("termsNotice")}</AppText>
    </View>
  );
}
