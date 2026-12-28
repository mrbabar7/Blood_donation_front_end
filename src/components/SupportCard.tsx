import React from "react";
import { StyleSheet, View } from "react-native";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import type { SupportState } from "../utils/supportAvailability";
import AppText from "./AppText";
import { LargeButton } from "./DesignKit";
import GradientTile from "./GradientTile";
import Icon from "./Icon";
import type { TranslationKey } from "../i18n/translations";

type IconName = React.ComponentProps<typeof Icon>["name"];

const LINE: Record<SupportState, { key: TranslationKey; icon: IconName }> = {
  available: { key: "spAvailable", icon: "checkmark-circle-outline" },
  busy: { key: "spBusy", icon: "time-outline" },
  unavailable: { key: "spUnavailable", icon: "time-outline" },
  disabled: { key: "spOff", icon: "time-outline" },
  checking: { key: "spChecking", icon: "time-outline" },
  unknown: { key: "spUnknown", icon: "cloud-offline-outline" },
};

/** Help Center: whether an agent is free, Help Chat, and the call button only while one is. */
export default function SupportCard({ state, chat, hours, onChat, onCall, onCheck }: {
  state: SupportState;
  /** Help Chat is turned on in Admin. */
  chat: boolean;
  hours: string;
  onChat: () => void;
  onCall: () => void;
  onCheck: () => void;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const tone = state === "available" ? d.teal : d.muted;
  const quiet = { backgroundColor: d.canvasAlt, borderColor: d.border };
  return (
    <View style={[styles.card, { backgroundColor: d.surface, borderColor: d.border }]}>
      <View style={{ flexDirection: row, alignItems: "center", gap: 14 }}>
        <GradientTile kind="teal" size={52}>
          <Icon name="headset-outline" size="large" color="#FFFFFF" />
        </GradientTile>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="h3" style={{ color: d.ink, textAlign: align }}>{t("hcTalkToTeam")}</AppText>
          <View testID={`support-${state}`} accessible accessibilityLiveRegion="polite" accessibilityLabel={t(LINE[state].key)} style={{ flexDirection: row, alignItems: "center", gap: 7, marginTop: 4 }}>
            <Icon name={LINE[state].icon} size={16} color={tone} />
            <AppText variant="label" weight="semibold" style={{ color: tone, textAlign: align, flex: 1 }}>{t(LINE[state].key)}</AppText>
          </View>
        </View>
      </View>

      <View style={{ gap: 10, marginTop: 16 }}>
        {chat ? <LargeButton label={t("spOpenChat")} onPress={onChat} icon={<Icon name="chatbubble-ellipses-outline" size={20} color="#FFFFFF" />} /> : null}
        {state === "available" ? (
          <LargeButton label={t("hcCallSupport")} variant="outline" onPress={onCall} icon={<Icon name="call-outline" size={20} color={d.ink} />} />
        ) : state === "unknown" ? (
          <LargeButton label={t("spCheckAgain")} variant="outline" onPress={onCheck} />
        ) : state === "checking" ? (
          <View style={[styles.waiting, quiet]} />
        ) : (
          <View style={[styles.note, quiet, { flexDirection: row }]}>
            <Icon name="call-outline" size={20} color={d.muted} />
            <View style={{ flex: 1 }}>
              <AppText variant="body" weight="semibold" style={{ color: d.text2, textAlign: align }}>{t("spNoCalls")}</AppText>
              {state === "busy" ? <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{t("spUpdates")}</AppText>
                : chat ? <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{t("spMessageUs")}</AppText> : null}
            </View>
          </View>
        )}
      </View>
      {state === "available" ? <AppText variant="label" weight="regular" style={[styles.foot, { color: d.muted }]}>{t("spInApp")}</AppText> : null}
      {hours ? <AppText variant="label" weight="regular" style={[styles.foot, { color: d.muted }]}>{`${t("hcSupportHoursLabel")}: ${hours}`}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, borderRadius: 20, borderWidth: 1, marginBottom: 26 },
  note: { alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1 },
  waiting: { height: 50, borderRadius: 26, borderWidth: 1 },
  foot: { textAlign: "center", marginTop: 10 },
});
