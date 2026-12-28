import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import Icon from "../Icon";
import { useDesign } from "../../theme/redesign";
import { textStyle } from "../../theme/typography";
import { useOrgText, OrgTextKey } from "../../i18n/organizationTranslations";
import type { InboxRow } from "../../api/conversations";
import { kindKey, previewOf } from "../../chat/conversationModel";
import { agoView } from "../../organizations/workspace";
import { useShownName } from "../../hooks/useShownName";

const KIND_ICON: Record<string, any> = {
  bloodbank_request: "water-outline",
  ambulance_trip: "car-outline",
  hospital_request: "medkit-outline",
};

/** One conversation in an organization's shared inbox. */
export default function StaffConversationRow({ row, onPress }: { row: InboxRow; onPress: () => void }) {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const shown = useShownName();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const align = isRTL ? "right" : "left";
  const preview = previewOf(row.lastMessage);
  const fromMe = row.lastMessage && row.lastMessage.side === "org";
  const ago = row.lastMessageAt ? agoView(row.lastMessageAt) : null;
  const name = shown(row.requesterName) || t("convRoleRequester");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${t(kindKey(row.kind))}${row.unread ? `, ${t("convUnreadCount", { n: row.unread })}` : ""}`}
      style={[styles.row, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: d.border }]}
    >
      <View style={[styles.avatar, { backgroundColor: d.canvasAlt }]}>
        <Icon name={KIND_ICON[row.kind] || "chatbubble-outline"} size={22} color={d.red} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6 }}>
          <Text numberOfLines={1} style={[styles.name, { color: d.ink, textAlign: align, flexShrink: 1 }]}>{name}</Text>
          <View style={{ flex: 1 }} />
          {ago ? <Text style={[styles.time, { color: d.muted }]}>{tk(ago.key, { n: ago.n })}</Text> : null}
        </View>
        <Text numberOfLines={1} style={[styles.sub, { color: d.text2, textAlign: align }]}>
          {[t(kindKey(row.kind)), row.title, row.branchName].filter(Boolean).join(" · ")}
        </Text>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6 }}>
          <Text numberOfLines={1} style={[styles.preview, { color: row.unread ? d.ink : d.muted, textAlign: align, flex: 1, fontWeight: row.unread ? "600" : "400" }]}>
            {fromMe ? `${t("convYou")}: ` : ""}
            {preview.key ? t(preview.key) : preview.text}
          </Text>
          {row.unread > 0 ? (
            <View style={[styles.badge, { backgroundColor: d.red }]}>
              <Text style={styles.badgeText}>{row.unread > 99 ? "99+" : String(row.unread)}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { padding: 12, gap: 12, alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  name: { ...textStyle("body"), fontWeight: "600" },
  time: { ...textStyle("caption") },
  sub: { ...textStyle("caption"), marginTop: 1 },
  preview: { ...textStyle("bodySmall"), marginTop: 2 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
});
