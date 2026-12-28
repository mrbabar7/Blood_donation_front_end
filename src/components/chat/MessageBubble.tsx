import React, { memo, useRef } from "react";
import { Platform, Pressable, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import AppText from "../AppText";
import Icon from "../Icon";
import ConversationImage from "./ConversationImage";
import { isUrduText, Ticks } from "./parts";
import { useDesign } from "../../theme/redesign";
import { useChatText } from "../../i18n/chatTranslations";
import { chatClock } from "../../chat/context";
import { senderRoleKey } from "../../chat/conversationModel";
import { ms, previewOf, reactionChips, tickOf, type LocalMessage } from "../../chat/model";
import { lang as langOf } from "../../utils/lifecycleTime";
import { useShownName } from "../../hooks/useShownName";

type Props = {
  message: LocalMessage;
  first: boolean;
  last: boolean;
  myId: string;
  /** Several people can write on one side (an organization's team): show who. */
  showSender: boolean;
  canReply: boolean;
  highlighted: boolean;
  /** Whether a live location is still running at the time of drawing. */
  now: number;
  onReply: (m: LocalMessage) => void;
  /** Left out where a message has no actions (Help Chat). */
  onMenu?: (m: LocalMessage) => void;
  onRetry: (m: LocalMessage) => void;
  onQuote: (id: string) => void;
  onReactions: (m: LocalMessage) => void;
  onPhoto: (m: LocalMessage) => void;
  onLocation: (m: LocalMessage) => void;
};

function MessageBubble({ message: m, first, last, myId, showSender, canReply, highlighted, now, onReply, onMenu, onRetry, onQuote, onReactions, onPhoto, onLocation }: Props) {
  const d = useDesign();
  const shown = useShownName();
  const { t, isRTL, language } = useChatText();
  const clock = (iso: string | null | undefined) => chatClock(ms(iso), langOf(language));
  const swipe = useRef<SwipeableMethods>(null);
  const right = m.from !== "them";
  const mine = right ? (d.dark ? "#114A3F" : "#D8F3EA") : d.surface;
  const chips = reactionChips(m, myId);
  const time = clock(m.createdAt);
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const align = isRTL ? ("right" as const) : ("left" as const);

  if (m.type === "deleted")
    return (
      <Pressable onLongPress={onMenu && (() => onMenu(m))} accessibilityLabel={`${t("chatDeleted")}, ${time}`}
        style={{ alignSelf: right ? "flex-end" : "flex-start", marginTop: first ? 8 : 2, marginHorizontal: 12, flexDirection: rowDir, alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: d.border }}>
        <Icon name="ban-outline" size={15} color={d.muted} />
        <AppText variant="bodySmall" style={{ color: d.text2 }}>{t("chatDeleted")}</AppText>
        <AppText variant="caption" style={{ color: d.muted }}>{time}</AppText>
      </Pressable>
    );

  const loc = m.location;
  const liveNow = !!loc?.isLive && ms(loc.expiresAt) > now;
  const quote = m.replyTo;
  const q = quote && !quote.deleted ? previewOf(quote) : null;
  const words = [m.text, m.type === "image" ? t("chatPhoto") : "", loc ? `${t("chatLocationShared")} ${loc.label}` : ""].filter(Boolean).join(", ");
  const urdu = isUrduText(m.text);

  const bubble = (
    <View style={{ marginTop: first ? 8 : 2, marginHorizontal: 12, alignItems: right ? "flex-end" : "flex-start" }}>
      {/* A layout box, not one accessible element: the quote, photo and map inside are buttons */}
      <Pressable
        testID={`message-${m.id}`}
        onLongPress={onMenu && (() => onMenu(m))}
        onPress={m.local === "failed" ? () => onRetry(m) : undefined}
        delayLongPress={300}
        accessibilityLabel={`${right ? t("chatYou") : shown(m.senderName)}: ${words}, ${time}${m.editedAt ? `, ${t("chatEdited")}` : ""}`}
        accessibilityActions={onMenu && [{ name: "longpress", label: t("chatMenu") }]}
        onAccessibilityAction={onMenu && (() => onMenu(m))}
        style={{
          maxWidth: "82%",
          borderRadius: 18,
          borderBottomRightRadius: right && last ? 5 : 18,
          borderBottomLeftRadius: !right && last ? 5 : 18,
          borderWidth: highlighted ? 2 : 1,
          borderColor: highlighted ? d.teal : right ? "transparent" : d.borderSoft,
          backgroundColor: mine,
          padding: 4,
        }}
      >
        {first && showSender && m.from !== "me" ? (
          <AppText variant="caption" weight="semibold" numberOfLines={1} style={{ color: d.teal, paddingHorizontal: 8, paddingTop: 3, textAlign: align }}>
            {shown(m.senderName)}{m.senderRole ? ` · ${t(senderRoleKey(m.senderRole))}` : ""}
          </AppText>
        ) : null}
        {quote ? (
          <Pressable onPress={() => !quote.deleted && onQuote(quote.id)} disabled={!!quote.deleted} accessibilityRole="button"
            style={{ flexDirection: rowDir, margin: 3, borderRadius: 12, overflow: "hidden", backgroundColor: d.dark ? "rgba(255,255,255,0.08)" : "rgba(10,60,50,0.07)" }}>
            <View style={{ width: 4, backgroundColor: d.teal }} />
            <View style={{ flexShrink: 1, paddingHorizontal: 9, paddingVertical: 5 }}>
              {quote.deleted ? (
                <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("chatReplyGone")}</AppText>
              ) : (
                <>
                  <AppText variant="caption" weight="semibold" numberOfLines={1} style={{ color: d.teal, textAlign: align }}>{quote.senderId === myId ? t("chatYou") : shown(quote.senderName)}</AppText>
                  <AppText variant="bodySmall" numberOfLines={2} style={{ color: d.text2, textAlign: align }}>{q?.key ? t(q.key) : q?.text}</AppText>
                </>
              )}
            </View>
          </Pressable>
        ) : null}
        {m.type === "image" ? (
          <View>
            <ConversationImage path={m.image?.path ?? ""} localUri={m.file?.uri} width={m.image?.width} height={m.image?.height} failedText={t("chatPhotoFailed")} label={t("chatOpenPhoto")}
              onPress={() => (m.local === "failed" ? onRetry(m) : onPhoto(m))} onLongPress={onMenu && (() => onMenu(m))} />
            {m.local === "sending" && m.progress !== undefined ? (
              <View accessibilityLabel={`${t("chatTickSending")} ${Math.round(m.progress * 100)}%`} style={{ position: "absolute", left: 10, right: 10, bottom: 10, height: 6, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.45)" }}>
                <View style={{ width: `${Math.max(4, Math.round(m.progress * 100))}%`, height: 6, borderRadius: 3, backgroundColor: "#FFFFFF" }} />
              </View>
            ) : null}
          </View>
        ) : null}
        {loc ? (
          <Pressable onPress={() => onLocation(m)} onLongPress={onMenu && (() => onMenu(m))} accessibilityRole="button" accessibilityLabel={`${t("chatOpenMap")}, ${loc.label || t("chatLocationShared")}`} style={{ width: 240 }}>
            <MapView style={{ width: 240, height: 130, borderRadius: 14, overflow: "hidden" }} pointerEvents="none" liteMode={Platform.OS === "android"} scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false} toolbarEnabled={false}
              region={{ latitude: loc.latitude, longitude: loc.longitude, latitudeDelta: 0.008, longitudeDelta: 0.008 }}>
              <Marker coordinate={{ latitude: loc.latitude, longitude: loc.longitude }} />
            </MapView>
            <View style={{ paddingHorizontal: 8, paddingTop: 7, gap: 1 }}>
              {loc.isLive ? (
                <View style={{ flexDirection: rowDir, alignItems: "center", gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: liveNow ? d.red : d.muted }} />
                  <AppText variant="bodySmall" weight="semibold" style={{ color: liveNow ? d.red : d.text2 }}>{liveNow ? t("chatLiveNow", { time: clock(loc.expiresAt) }) : t("chatLiveEnded")}</AppText>
                </View>
              ) : null}
              <AppText variant="bodySmall" weight="semibold" style={{ color: d.ink, textAlign: align }}>{loc.label || t("chatLocationShared")}</AppText>
              <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{`${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`}</AppText>
              <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{t("chatLocationNotAddress")}</AppText>
            </View>
          </Pressable>
        ) : null}
        {m.text ? (
          <AppText variant="bodyLarge" style={{ color: d.ink, paddingHorizontal: 9, paddingTop: 5, maxWidth: m.type === "image" ? 230 : undefined, ...(urdu ? { lineHeight: 28 } : {}), textAlign: urdu ? "right" : "left", writingDirection: urdu ? "rtl" : "ltr" }}>{m.text}</AppText>
        ) : null}
        <View style={{ flexDirection: rowDir, alignSelf: isRTL ? "flex-start" : "flex-end", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingBottom: 2 }}>
          {m.editedAt ? <AppText variant="caption" style={{ color: d.text2 }}>{t("chatEdited")}</AppText> : null}
          <AppText variant="caption" style={{ color: d.text2 }}>{time}</AppText>
          {m.from === "me" ? <Ticks tick={tickOf(m)} /> : null}
        </View>
      </Pressable>
      {chips.length ? (
        <Pressable testID={`reactions-${m.id}`} onPress={() => onReactions(m)} accessibilityRole="button" accessibilityLabel={`${t("chatReactionsTitle")}: ${chips.map((c) => `${c.emoji} ${c.count}`).join(", ")}`} hitSlop={8}
          style={{ flexDirection: "row", gap: 4, marginTop: -6, marginHorizontal: 10 }}>
          {chips.map((c) => (
            <View key={c.emoji} style={{ flexDirection: "row", alignItems: "center", gap: 3, borderRadius: 12, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 1, backgroundColor: c.mine ? d.tealTint : d.surface, borderColor: c.mine ? d.teal : d.border }}>
              <AppText variant="caption">{c.emoji}</AppText>
              {c.count > 1 ? <AppText variant="caption" weight="semibold" style={{ color: d.ink }}>{c.count}</AppText> : null}
            </View>
          ))}
        </Pressable>
      ) : null}
      {m.local === "failed" ? (
        <Pressable onPress={() => onRetry(m)} accessibilityRole="button" hitSlop={8} style={{ paddingHorizontal: 6, paddingTop: 3 }}>
          <AppText variant="caption" weight="semibold" style={{ color: d.red }}>{t("chatNotSent")}</AppText>
        </Pressable>
      ) : null}
    </View>
  );

  if (!canReply || m.local) return bubble;
  return (
    <ReanimatedSwipeable ref={swipe} friction={2} leftThreshold={48} overshootLeft={false}
      renderLeftActions={() => (
        <View style={{ width: 64, alignItems: "center", justifyContent: "center" }}>
          <Icon name="arrow-undo" size={22} color={d.teal} />
        </View>
      )}
      onSwipeableOpen={() => {
        swipe.current?.close();
        onReply(m);
      }}>
      {bubble}
    </ReanimatedSwipeable>
  );
}

// Only a live location looks at the clock, so the minute tick redraws nothing else
export default memo(MessageBubble, (a, b) => {
  const keys = Object.keys(b) as (keyof Props)[];
  return keys.every((k) => (k === "now" ? !b.message.location?.isLive || a.now === b.now : a[k] === b[k]));
});
