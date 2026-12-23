import React, { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import Icon from "../Icon";
import { useDesign } from "../../theme/redesign";
import { textStyle } from "../../theme/typography";
import { useSocket } from "../../context/SocketContext";
import { useOrgText, OrgTextKey } from "../../i18n/organizationTranslations";
import { conversationsApi, InboxRow } from "../../api/conversations";
import { kindKey, previewOf } from "../../chat/conversationModel";
import { agoView } from "../../organizations/workspace";

const KIND_ICON: Record<string, any> = {
  bloodbank_reservation: "water-outline",
  ambulance_trip: "car-outline",
  hospital_request: "medkit-outline",
};

/** One conversation row; used by the person's inbox and by the staff inbox. */
export function ConversationRow({ row, side, onPress }: { row: InboxRow; side: "user" | "org"; onPress: () => void }) {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const align = isRTL ? "right" : "left";
  const preview = previewOf(row.lastMessage);
  const fromMe = row.lastMessage && row.lastMessage.side === side;
  const ago = row.lastMessageAt ? agoView(row.lastMessageAt) : null;
  const name = side === "user" ? row.organization.name : row.requesterName || t("convRoleRequester");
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
          {side === "user" && row.organization.verified ? <Icon symbol="verified" size={16} color={d.red} /> : null}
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

/**
 * Conversations with blood banks, ambulance services and hospitals, shown above the
 * donor and seeker chats in the Chats tab. Works the same in donor and seeker mode,
 * so nobody has to switch modes to reply to a provider.
 */
export default function ServiceConversations({ refreshKey = 0 }: { refreshKey?: number }) {
  const d = useDesign();
  const router = useRouter();
  const socket = useSocket();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string) => tk(k as OrgTextKey);
  const [rows, setRows] = useState<InboxRow[]>([]);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(() => {
    conversationsApi
      .inbox()
      .then((r) => setRows(r.items))
      .catch(() => {});
  }, []);
  useFocusEffect(load);
  useEffect(() => {
    if (refreshKey) load();
  }, [refreshKey, load]);
  useEffect(() => {
    if (!socket) return;
    const onAny = (p: any) => {
      if (p?.side !== "org" && p?.message?.side !== "org" && !p?.conversationId) return;
      load();
    };
    socket.on("conv:message", onAny);
    socket.on("conv:read_self", onAny);
    return () => {
      socket.off("conv:message", onAny);
      socket.off("conv:read_self", onAny);
    };
  }, [socket, load]);

  if (!rows.length) return null;
  const shown = showAll ? rows : rows.slice(0, 4);
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={[styles.heading, { color: d.text2, textAlign: isRTL ? "right" : "left" }]}>{t("convProvidersHeading")}</Text>
      <View style={[styles.card, { backgroundColor: d.surface, borderColor: d.border }]}>
        {shown.map((row) => (
          <ConversationRow key={row.id} row={row} side="user" onPress={() => router.push({ pathname: "/conversation/[id]", params: { id: row.id } } as any)} />
        ))}
        {rows.length > 4 ? (
          <Pressable onPress={() => setShowAll((v) => !v)} style={{ padding: 12 }} accessibilityRole="button">
            <Text style={[styles.more, { color: d.red }]}>{t(showAll ? "convShowFewer" : "convShowAll")}</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={[styles.heading, { color: d.text2, textAlign: isRTL ? "right" : "left", marginTop: 16 }]}>{t("convPeopleHeading")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { ...textStyle("caption"), textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  row: { padding: 12, gap: 12, alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  name: { ...textStyle("body"), fontWeight: "600" },
  time: { ...textStyle("caption") },
  sub: { ...textStyle("caption"), marginTop: 1 },
  preview: { ...textStyle("bodySmall"), marginTop: 2 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  more: { ...textStyle("bodySmall"), textAlign: "center", fontWeight: "600" },
});
