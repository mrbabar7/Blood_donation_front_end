import React from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Avatar, Card as DCard } from "./DesignKit";
import Icon from "./Icon";
import StatusBadge from "./StatusBadge";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { useLanguage } from "../context/LanguageContext";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { BUTTON_RADIUS } from "../theme/tokens";

export type RequestCardAction = {
  key: string;
  label: string;
  onPress: () => void;
  /** primary = the forward action, secondary = supporting (Message), danger = destructive (Release). */
  variant: "primary" | "secondary" | "danger";
  icon?: MaterialSymbolName;
  loading?: boolean;
  disabled?: boolean;
};

export type RequestCardLink = { key: string; label: string; onPress: () => void; disabled?: boolean };

function ActionButton({ a }: { a: RequestCardAction }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const off = !!(a.disabled || a.loading);
  const color = a.variant === "primary" ? "#FFFFFF" : a.variant === "danger" ? d.red : d.ink;
  const box =
    a.variant === "primary"
      ? { backgroundColor: d.buttonBottom, borderWidth: 0 }
      : a.variant === "danger"
      ? { backgroundColor: d.dark ? "#2A1519" : "#FDECEF", borderWidth: 1, borderColor: d.dark ? d.red + "66" : "#F6C5CD" }
      : { backgroundColor: d.surface, borderWidth: 1, borderColor: d.border };
  return (
    <Pressable
      onPress={a.onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={a.label}
      accessibilityState={{ disabled: off, busy: !!a.loading }}
      style={({ pressed }) => [
        {
          // Wraps instead of overflowing: grows to share a line, never narrower than ~104 and never
          // wider than the card; the label itself may take two lines (long Urdu labels).
          flexGrow: 1,
          flexShrink: 1,
          minWidth: 104,
          maxWidth: "100%",
          minHeight: 44,
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: BUTTON_RADIUS,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: isRTL ? "row-reverse" : "row",
          opacity: a.loading ? 1 : a.disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        box,
      ]}
    >
      {a.loading ? (
        <View style={{ marginHorizontal: 6 }}>
          <ActivityIndicator size="small" color={a.variant === "primary" ? "#FFFFFF" : d.ink} />
        </View>
      ) : a.icon ? (
        <View style={{ marginHorizontal: 6 }}>
          <Icon symbol={a.icon} size="small" color={a.variant === "secondary" ? d.teal : color} />
        </View>
      ) : null}
      <Text numberOfLines={2} style={{ ...textStyle("label", "semibold"), color, flexShrink: 1, textAlign: "center" }}>
        {a.label}
      </Text>
    </Pressable>
  );
}

function MetaItem({ symbol, text }: { symbol: MaterialSymbolName; text: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", flexShrink: 1, maxWidth: "100%" }}>
      <Icon symbol={symbol} size={14} color={d.muted} />
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        style={{ ...textStyle("bodySmall"), color: d.text2, flexShrink: 1, marginHorizontal: 5, textAlign: isRTL ? "right" : "left" }}
      >
        {text}
      </Text>
    </View>
  );
}

/**
 * Compact request card, the same for both roles:
 *   top    - avatar, name (+ small subtitle) and the pressable status badge
 *   middle - address / location and date / time, each with its icon (wraps on narrow screens)
 *   notes  - only the dynamic notices that matter right now (deadline, reason, reminder state...)
 *   bottom - the valid actions as wrapping buttons (primary / secondary / danger), then text links
 * Every text is single-line + ellipsized (or two lines for buttons) so long names, addresses and
 * Urdu labels cannot overflow; rows mirror in RTL.
 */
function RequestCard({
  status,
  onBadgePress,
  name,
  subtitle,
  avatarUri,
  avatarFallback,
  location,
  dateText,
  notes,
  actions,
  links,
  footer,
}: {
  status: string;
  onBadgePress: (status: string) => void;
  name: string;
  subtitle?: string;
  avatarUri?: string | null;
  avatarFallback?: string;
  location?: string;
  dateText?: string;
  notes?: React.ReactNode;
  actions?: RequestCardAction[];
  links?: RequestCardLink[];
  footer?: React.ReactNode;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const gap = isRTL ? { marginRight: 10 } : { marginLeft: 10 };
  const visibleActions = (actions ?? []).filter(Boolean);
  const visibleLinks = (links ?? []).filter(Boolean);
  return (
    <DCard style={{ marginBottom: 14, padding: 14 }}>
      <View style={{ flexDirection: rowDir, alignItems: "center" }}>
        <Avatar letter={avatarFallback || name || "?"} uri={avatarUri} size={44} />
        <View style={[{ flex: 1, minWidth: 0, marginHorizontal: 0 }, gap, isRTL ? { marginLeft: 8 } : { marginRight: 8 }]}>
          <Text numberOfLines={1} ellipsizeMode="tail" style={{ ...textStyle("button"), color: d.ink, textAlign: align }}>
            {name}
          </Text>
          {!!subtitle && (
            <Text numberOfLines={1} ellipsizeMode="tail" style={{ ...textStyle("bodySmall"), color: d.muted, textAlign: align }}>
              {subtitle}
            </Text>
          )}
        </View>
        <StatusBadge status={status} onPress={onBadgePress} />
      </View>

      {(!!location || !!dateText) && (
        <View style={{ flexDirection: rowDir, flexWrap: "wrap", columnGap: 14, rowGap: 6, marginTop: 10 }}>
          {!!location && <MetaItem symbol="locationOn" text={location} />}
          {!!dateText && <MetaItem symbol="schedule" text={dateText} />}
        </View>
      )}

      {notes}

      {visibleActions.length > 0 && (
        <View style={{ flexDirection: rowDir, flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {visibleActions.map((a) => (
            <ActionButton key={a.key} a={a} />
          ))}
        </View>
      )}
      {footer}
      {visibleLinks.length > 0 && (
        <View style={{ flexDirection: rowDir, flexWrap: "wrap", columnGap: 18, rowGap: 6, marginTop: 12 }}>
          {visibleLinks.map((l) => (
            <Pressable key={l.key} onPress={l.onPress} disabled={l.disabled} hitSlop={8} accessibilityRole="button" style={{ opacity: l.disabled ? 0.5 : 1, maxWidth: "100%" }}>
              <Text numberOfLines={2} style={{ ...textStyle("bodySmall", "semibold"), color: d.red, textAlign: align }}>
                {l.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </DCard>
  );
}

export default React.memo(RequestCard);
