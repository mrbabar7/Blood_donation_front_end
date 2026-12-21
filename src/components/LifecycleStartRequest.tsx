// Seeker Home "Start a request" (UI/UX A, board 03): three rows, each opening the
// donor search with that method preselected; the New request flow (07) then opens
// with it. Shown only while the server says the new engine is on.
import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "./AppText";
import Icon from "./Icon";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { setStartMethod, START_METHODS, type StartMethod } from "../utils/lifecycleStartMethod";

const ROWS: Record<StartMethod, { title: string; desc: string; icon: string }> = {
  simple: { title: "lc2MethodSimple", desc: "lc2MethodSimpleDesc", icon: "water-outline" },
  streak: { title: "lc2MethodStreak", desc: "lc2MethodStreakDesc", icon: "layers-outline" },
  appointment: { title: "lc2MethodAppointment", desc: "lc2MethodAppointmentDesc", icon: "calendar-outline" },
};

export default function LifecycleStartRequest() {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  return (
    <View testID="lc-start-request" style={{ gap: 8, marginBottom: 18 }}>
      <AppText variant="label" weight="semibold" style={{ color: d.text2, textAlign: align }}>{t("lc2StartRequest")}</AppText>
      {START_METHODS.map((m) => (
        <Pressable
          key={m}
          testID={`lc-start-${m}`}
          accessibilityRole="button"
          onPress={() => {
            setStartMethod(m);
            router.push({ pathname: "/guided-search", params: { method: m } } as any);
          }}
          style={{ flexDirection: row, alignItems: "center", gap: 12, minHeight: 56, borderWidth: 1, borderColor: d.border, borderRadius: 16, padding: 12, backgroundColor: d.surface }}
        >
          <Icon name={ROWS[m].icon as any} size={22} color={d.teal} />
          <View style={{ flex: 1 }}>
            <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{tr(ROWS[m].title)}</AppText>
            <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{tr(ROWS[m].desc)}</AppText>
          </View>
          <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={d.muted} />
        </Pressable>
      ))}
    </View>
  );
}
