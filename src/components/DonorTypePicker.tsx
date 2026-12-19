// import React from "react";
// import { View, Pressable, Text } from "react-native";
// import { Ionicons } from "@expo/vector-icons";
// import { useAppTheme } from "../theme/ThemeContext";
// import { useLanguage } from "../context/LanguageContext";
// import { useDonorTypeText } from "../i18n/donorTypeStrings";
// import { radii } from "../theme/tokens";
// import { textStyle } from "../theme/typography";

// export type DonorTypeValue = { donorType: "VOLUNTARY" | "COMPENSATION"; compensationRange: string | null };
// const RANGES = ["500", "1000", "1500", "2000"]; // maximum 2000, fixed choices only (no free text)

// // Registration / Edit-profile question: "آپ کس طرح ڈونیٹ کرنا چاہتے ہیں؟".
// // The word "Paid" is never shown. Compensation is only a fixed travel-cost range.
// export default function DonorTypePicker({ value, onChange }: { value: DonorTypeValue; onChange: (v: DonorTypeValue) => void }) {
//   const t = useDonorTypeText();
//   const { theme } = useAppTheme();
//   const { isRTL } = useLanguage();
//   const Option = ({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) => (
//     <Pressable onPress={onPress} style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 10, borderWidth: 1.5, borderColor: active ? theme.primary : theme.border, backgroundColor: active ? theme.primary + "14" : "transparent", borderRadius: radii.md, padding: 12 }}>
//       <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={22} color={active ? theme.primary : theme.textSecondary} />
//       <Text style={{ flex: 1, color: theme.textPrimary, ...textStyle("bodyLarge", "regular"), textAlign: isRTL ? "right" : "left" }}>{label}</Text>
//     </Pressable>
//   );
//   return (
//     <View style={{ gap: 8 }}>
//       <Text style={{ color: theme.textPrimary, ...textStyle("h4"), textAlign: isRTL ? "right" : "left" }}>{t("donorTypeQuestion")}</Text>
//       <Option active={value.donorType === "VOLUNTARY"} label={t("donorTypeVoluntary")} onPress={() => onChange({ donorType: "VOLUNTARY", compensationRange: null })} />
//       <Option active={value.donorType === "COMPENSATION"} label={t("donorTypeCompensation")} onPress={() => onChange({ donorType: "COMPENSATION", compensationRange: value.compensationRange })} />
//       {value.donorType === "COMPENSATION" && (
//         <View style={{ gap: 6 }}>
//           <Text style={{ color: theme.textSecondary, ...textStyle("label", "regular"), textAlign: isRTL ? "right" : "left" }}>{t("expectedCompensation")} ({t("optional")})</Text>
//           <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
//             {RANGES.map((r) => {
//               const on = value.compensationRange === r;
//               return (
//                 <Pressable key={r} onPress={() => onChange({ donorType: "COMPENSATION", compensationRange: on ? null : r })} style={{ borderRadius: radii.pill, borderWidth: 1.5, borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.primary : "transparent", paddingHorizontal: 16, paddingVertical: 8 }}>
//                   <Text style={{ color: on ? "#fff" : theme.textPrimary, ...textStyle("body", "bold") }}>{r}</Text>
//                 </Pressable>
//               );
//             })}
//           </View>
//         </View>
//       )}
//       <Text style={{ color: theme.textSecondary, ...textStyle("bodySmall"), textAlign: isRTL ? "right" : "left" }}>{t("termsNotice")}</Text>
//     </View>
//   );
// }

import React from "react";
import { View, Pressable, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../theme/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import { useDonorTypeText } from "../i18n/donorTypeStrings";
import { radii } from "../theme/tokens";
import { textStyle } from "../theme/typography";

export type DonorTypeValue = {
  donorType: "VOLUNTARY" | "COMPENSATION";
  compensationRange: string | null;
};
const RANGES = ["500", "1000", "1500", "2000"]; // maximum 2000, fixed choices only (no free text)

export default function DonorTypePicker({
  value,
  onChange,
  premium = false,
}: {
  value: DonorTypeValue;
  onChange: (v: DonorTypeValue) => void;
  premium?: boolean;
}) {
  const t = useDonorTypeText();
  const { theme } = useAppTheme();
  const { isRTL } = useLanguage();
  const Option = ({
    active,
    label,
    onPress,
  }: {
    active: boolean;
    label: string;
    onPress: () => void;
  }) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        gap: 12,
        borderWidth: active ? 1.7 : 1.2,
        borderColor: active
          ? theme.primary
          : premium
            ? "#E8D7DA"
            : theme.border,
        backgroundColor: active
          ? theme.primary + (premium ? "20" : "14")
          : premium
            ? theme.surface
            : "transparent",
        borderRadius: premium ? 25 : radii.md,
        paddingHorizontal: premium ? 17 : 12,
        paddingVertical: premium ? 16 : 12,
        opacity: pressed ? 0.84 : 1,
        minHeight: premium ? 62 : undefined,
      })}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: active ? theme.primary + "18" : "transparent",
        }}
      >
        <Ionicons
          name={active ? "radio-button-on" : "radio-button-off"}
          size={22}
          color={active ? theme.primary : theme.textSecondary}
        />
      </View>
      <Text
        style={{
          flex: 1,
          color: theme.textPrimary,
          ...textStyle("bodyLarge", active ? "semibold" : "regular"),
          textAlign: isRTL ? "right" : "left",
        }}
      >
        {label}
      </Text>
      {active && premium ? (
        <Ionicons name="checkmark-circle" size={20} color={theme.primary} />
      ) : null}
    </Pressable>
  );
  return (
    <View style={{ gap: premium ? 11 : 8 }}>
      <Text
        style={{
          color: theme.textPrimary,
          ...textStyle("h4"),
          textAlign: isRTL ? "right" : "left",
        }}
      >
        {t("donorTypeQuestion")}
      </Text>
      <Option
        active={value.donorType === "VOLUNTARY"}
        label={t("donorTypeVoluntary")}
        onPress={() =>
          onChange({ donorType: "VOLUNTARY", compensationRange: null })
        }
      />
      <Option
        active={value.donorType === "COMPENSATION"}
        label={t("donorTypeCompensation")}
        onPress={() =>
          onChange({
            donorType: "COMPENSATION",
            compensationRange: value.compensationRange,
          })
        }
      />
      {value.donorType === "COMPENSATION" && (
        <View style={{ gap: 9, paddingTop: 4 }}>
          <Text
            style={{
              color: theme.textSecondary,
              ...textStyle("label", "regular"),
              textAlign: isRTL ? "right" : "left",
            }}
          >
            {t("expectedCompensation")} ({t("optional")})
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>
            {RANGES.map((r) => {
              const on = value.compensationRange === r;
              return (
                <Pressable
                  key={r}
                  onPress={() =>
                    onChange({
                      donorType: "COMPENSATION",
                      compensationRange: on ? null : r,
                    })
                  }
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => ({
                    borderRadius: premium ? 22 : radii.pill,
                    borderWidth: 1.4,
                    borderColor: on ? theme.primary : theme.border,
                    backgroundColor: on
                      ? theme.primary
                      : premium
                        ? theme.surface
                        : "transparent",
                    paddingHorizontal: premium ? 19 : 16,
                    paddingVertical: premium ? 12 : 8,
                    opacity: pressed ? 0.82 : 1,
                  })}
                >
                  <Text
                    style={{
                      color: on ? "#fff" : theme.textPrimary,
                      ...textStyle("body", "bold"),
                    }}
                  >
                    {r}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      <Text
        style={{
          color: theme.textSecondary,
          ...textStyle("bodySmall"),
          textAlign: isRTL ? "right" : "left",
          lineHeight: 19,
        }}
      >
        {t("termsNotice")}
      </Text>
    </View>
  );
}
