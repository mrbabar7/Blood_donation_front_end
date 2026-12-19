import React from "react";
import { Pressable, Text, View } from "react-native";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { useLanguage } from "../context/LanguageContext";
import Icon from "./Icon";
import AppModal, { AppModalTone } from "./AppModal";
import type { BadgeTone } from "../utils/requestLifecycle";
import { statusBadgeSpec, statusInfoKey } from "../utils/requestStatusBadge";

type Design = ReturnType<typeof useDesign>;

/** Semantic colours from the design tokens (light + dark); one place for every request badge. */
export const badgeColors = (d: Design, tone: BadgeTone) => {
  switch (tone) {
    case "success":
      return { bg: d.okBg, border: d.okBorder, icon: d.okIcon, text: d.okText };
    case "warning":
      return { bg: d.warnBg, border: d.warnBorder, icon: d.warnIcon, text: d.dark ? d.warnText : "#7A4E06" };
    case "info":
      return { bg: d.infoBg, border: d.infoBorder, icon: d.infoIcon, text: d.infoText };
    case "danger":
      return { bg: d.redTint, border: d.dark ? d.red + "66" : "#F1CFCB", icon: d.red, text: d.red };
    default:
      return { bg: d.segment, border: d.border, icon: "#6B7680", text: d.text2 };
  }
};

/**
 * Compact, pressable status badge for a request. The label is the concise one ("Locked"), never
 * the backend value; tapping it asks the parent to open the full explanation (a modal - works on
 * touch screens, unlike a hover tooltip). One line, ellipsized, so it can never push a card wider.
 */
export default function StatusBadge({ status, onPress }: { status?: string | null; onPress?: (status: string) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const spec = statusBadgeSpec(status);
  const c = badgeColors(d, spec.tone);
  const label = t(spec.label);
  return (
    <Pressable
      onPress={() => onPress?.(String(status ?? ""))}
      hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={t("rsBadgeA11y").replace("{label}", label)}
      accessibilityHint={t("rsBadgeHint")}
      style={{
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        alignSelf: "center",
        flexShrink: 1,
        maxWidth: "46%",
        minHeight: 26,
        paddingHorizontal: 8,
        borderRadius: 14,
        borderWidth: 1,
        backgroundColor: c.bg,
        borderColor: c.border,
      }}
    >
      <Icon symbol={spec.icon} size={14} color={c.icon} />
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        style={{ ...textStyle("bodySmall", "semibold"), color: c.text, flexShrink: 1, marginHorizontal: 5 }}
      >
        {label}
      </Text>
      <View style={{ opacity: 0.7 }}>
        <Icon symbol="info" size={12} color={c.icon} />
      </View>
    </Pressable>
  );
}

const MODAL_TONE: Record<BadgeTone, AppModalTone> = {
  success: "success",
  warning: "warning",
  danger: "danger",
  info: "primary",
  neutral: "primary",
};

/** The full meaning of a status for the signed-in role. Mount ONE per screen. */
export function StatusInfoModal({ status, role, onClose }: { status: string | null; role: "seeker" | "donor"; onClose: () => void }) {
  const { t } = useLanguage();
  const spec = statusBadgeSpec(status);
  const message = status === null ? "" : t(statusInfoKey(spec, role));
  return (
    <AppModal
      visible={status !== null}
      onClose={onClose}
      tone={MODAL_TONE[spec.tone]}
      title={t(spec.label)}
      // An unrecognised value is shown as received, so support can tell what the server sent.
      message={!spec.known && status ? `${message}\n\n(${status})` : message}
      buttons={[{ label: t("closeLabel"), variant: "primary", onPress: onClose }]}
    />
  );
}
