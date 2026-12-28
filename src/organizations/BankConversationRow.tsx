import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { InboxRow } from "../api/conversations";
import { previewOf } from "../chat/conversationModel";
import { F } from "../theme/fonts";
import { BankCard, BankText, OrgInitials, useBankLook } from "./BankKit";
import { useStockText } from "./BloodStockParts";
import { agoView } from "./workspace";
import { useShownName } from "../hooks/useShownName";

/** One conversation in a blood bank's messages: who writes, about which request, and the last words. */
export default function BankConversationRow({ row: item, onPress }: { row: InboxRow; onPress: () => void }) {
  const { c, row, isRTL } = useBankLook();
  const { t } = useStockText();
  const name = useShownName()(item.requesterName) || t("convRoleRequester");
  const preview = previewOf(item.lastMessage);
  const words = preview.key ? t(preview.key) : preview.text;
  const ago = agoView(item.lastMessageAt);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[name, item.title, item.unread ? t("convUnreadCount", { n: item.unread }) : ""].filter(Boolean).join(", ")} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <BankCard style={{ flexDirection: row, alignItems: "center" }}>
        <OrgInitials name={name} slate />
        <View style={{ flex: 1, gap: 1 }}>
          <View style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
            <BankText size="strong" numberOfLines={1} style={{ flex: 1 }}>{name}</BankText>
            {!!ago && <BankText size="small" color={c.muted}>{t(ago.key, { n: ago.n })}</BankText>}
          </View>
          <BankText size="small" color={c.muted} numberOfLines={1}>{[item.title, item.branchName].filter(Boolean).join(isRTL ? "، " : ", ")}</BankText>
          <View style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
            <BankText numberOfLines={1} color={item.unread ? c.ink : c.text} style={[{ flex: 1 }, item.unread > 0 && { fontFamily: F.sansSemi }]}>{item.lastMessage?.side === "org" ? `${t("convYou")}: ${words}` : words}</BankText>
            {item.unread > 0 && (
              <View style={[styles.badge, { backgroundColor: c.maroon }]}>
                <BankText size="pill" color="#FFFFFF" maxFontSizeMultiplier={1}>{item.unread > 99 ? "99+" : item.unread}</BankText>
              </View>
            )}
          </View>
        </View>
      </BankCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({ badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" } });
