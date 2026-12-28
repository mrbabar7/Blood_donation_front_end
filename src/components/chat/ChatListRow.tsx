import React, { forwardRef, memo } from "react";
import { Pressable, View } from "react-native";
import AppText from "../AppText";
import Icon from "../Icon";
import { isUrduText, PresenceAvatar, RoundButton, rowTime, Ticks, useTone } from "./parts";
import { useDesign } from "../../theme/redesign";
import { useChatText } from "../../i18n/chatTranslations";
import { refText, rowLabel, rowStatus } from "../../chat/context";
import { ms, previewOf, tickOf } from "../../chat/model";
import type { ChatRow } from "../../api/chats";
import type { Lang } from "../../utils/lifecycleTime";
import { useShownName } from "../../hooks/useShownName";

type Props = {
  row: ChatRow;
  now: number;
  typing: boolean;
  canCall: boolean;
  onOpen: (r: ChatRow) => void;
  onMenu: (r: ChatRow) => void;
  onCall: (r: ChatRow) => void;
  callRef?: React.Ref<View>;
};

// One conversation: who, about what and how it stands, the last message and what is unread.
const ChatListRow = forwardRef<View, Props>(function ChatListRow({ row, now, typing, canCall, onOpen, onMenu, onCall, callRef }, ref) {
  const d = useDesign();
  const name = useShownName()(row.other.name);
  const { t, isRTL, language } = useChatText();
  const lang: Lang = language === "ur" ? "ur" : "en";
  const dir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const align = isRTL ? ("right" as const) : ("left" as const);
  const unread = row.unread > 0;
  const muted = ms(row.state.mutedUntil) > now;
  const status = rowStatus(row, t);
  const tone = useTone();
  const { last } = row;
  const preview = last ? previewOf(last) : null;
  const text = row.access.block === "PAUSED" ? t("chatPausedRow") : preview ? (preview.key ? t(preview.key) : preview.text) : t("chatNoMessages");
  const color = unread ? d.ink : d.text2;
  const label = rowLabel(row, t);
  return (
    <Pressable
      ref={ref}
      testID={`chat-row-${row.key}`}
      onPress={() => onOpen(row)}
      onLongPress={() => onMenu(row)}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={[name, row.other.online ? t("chatOnline") : "", label, status?.text, `#${row.reference}`, text, unread ? t("chatUnreadLabel", { n: row.unread }) : "", muted ? t("chatMuted") : "", row.state.pinned ? t("chatPinned") : ""].filter(Boolean).join(", ")}
      accessibilityActions={[{ name: "longpress", label: t("chatMenu") }]}
      onAccessibilityAction={() => onMenu(row)}
      style={({ pressed }) => ({ flexDirection: dir, alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: pressed ? d.divider : d.surface, borderBottomWidth: 1, borderColor: d.divider })}
    >
      <PresenceAvatar name={row.other.name} photo={row.other.photo} online={row.other.online} size={52} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: dir, alignItems: "center", gap: 6 }}>
          <AppText variant="bodyLarge" weight={unread ? "bold" : "semibold"} numberOfLines={1} style={{ color: d.ink, flexShrink: 1, textAlign: align }}>{name}</AppText>
          {row.other.verified ? <Icon symbol="verified" size={15} color={d.teal} /> : null}
          <View style={{ flex: 1 }} />
          {row.state.pinned ? <Icon name="pin" size={13} color={d.muted} /> : null}
          {muted ? <Icon name="notifications-off" size={13} color={d.muted} /> : null}
          <AppText variant="caption" weight={unread ? "semibold" : undefined} style={{ color: unread ? d.teal : d.muted }}>{rowTime(row.at, now, t, lang)}</AppText>
        </View>
        <AppText variant="caption" numberOfLines={2} style={{ color: d.text2, textAlign: align }}>
          {`${label} · ${refText(row.reference)}`}
          {status ? <AppText variant="caption" weight="semibold" style={{ color: tone(status.tone).fg }}>{` · ${status.text}`}</AppText> : null}
        </AppText>
        <View style={{ flexDirection: dir, alignItems: "center", gap: 5 }}>
          {typing ? (
            <AppText variant="label" weight="semibold" numberOfLines={1} style={{ color: d.teal, flex: 1, textAlign: align }}>{t("chatTyping")}</AppText>
          ) : (
            <>
              {last?.mine && last.type !== "deleted" && row.access.block !== "PAUSED" ? <Ticks tick={tickOf(last)} /> : null}
              {preview?.icon && row.access.block !== "PAUSED" ? <Icon name={preview.icon} size={14} color={color} /> : null}
              <AppText variant="label" weight={unread ? "semibold" : "regular"} numberOfLines={1} style={{ color, flex: 1, textAlign: align, writingDirection: isUrduText(text) ? "rtl" : "ltr" }}>{text}</AppText>
            </>
          )}
          {unread ? (
            <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", backgroundColor: muted ? d.muted : d.teal }}>
              <AppText variant="caption" weight="bold" maxFontSizeMultiplier={1} style={{ color: d.dark && !muted ? "#06231D" : "#FFFFFF" }}>{row.unread > 99 ? "99+" : row.unread}</AppText>
            </View>
          ) : null}
        </View>
      </View>
      {canCall ? (
        <View ref={callRef} collapsable={false}>
          <RoundButton icon="call-outline" label={`${t("chatCall")}, ${name}`} onPress={() => onCall(row)} color={d.teal} background={d.tealTint} size={44} />
        </View>
      ) : null}
    </Pressable>
  );
});
export default memo(ChatListRow);
