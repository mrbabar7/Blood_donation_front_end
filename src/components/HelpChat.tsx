import React, { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppText from "./AppText";
import { Card } from "./DesignKit";
import Icon from "./Icon";
import { SettingsFailed } from "./SettingsKit";
import Skeleton from "./Skeleton";
import ChatHeader from "./chat/ChatHeader";
import Composer from "./chat/Composer";
import MessageBubble from "./chat/MessageBubble";
import { dayName } from "./chat/parts";
import { agentOf, HELP_CHAT_MAX } from "../chat/helpChat";
import { rowsOf, type LocalMessage, type Row } from "../chat/model";
import { useAlert } from "../context/AlertContext";
import type { useHelpChat } from "../hooks/useHelpChat";
import { useKeyboardShown } from "../hooks/useKeyboardShown";
import { useNow } from "../hooks/useNow";
import { useChatText } from "../i18n/chatTranslations";
import { useDesign } from "../theme/redesign";
import { lang as langOf } from "../utils/lifecycleTime";

const QUESTIONS = ["spAsk1", "spAsk2", "spAsk3", "spAsk4"];
const none = () => {};

/** The conversation with the support team, shown inside Help Center. */
export default function HelpChat({ chat, onBack, onCall }: {
  chat: ReturnType<typeof useHelpChat>;
  onBack: () => void;
  /** Only while an agent can take a call. */
  onCall: (() => void) | null;
}) {
  const d = useDesign();
  const { t, isRTL, language } = useChatText();
  const lang = langOf(language);
  const alert = useAlert();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardShown();
  const now = useNow();
  const [suggestionsHidden, setSuggestionsHidden] = useState(false);
  const list = useRef<FlatList<Row>>(null);
  const { messages, typing, retry: resend } = chat;
  const rows = useMemo(() => rowsOf(messages, [], { hasMore: false }), [messages]);
  const questions = QUESTIONS.map((k) => t(k));

  const refused = useCallback((reason: string | null) => {
    if (reason) alert(t("chatFailed"), reason);
  }, [alert, t]);
  const send = (text: string) => {
    void chat.send(text).then(refused);
    list.current?.scrollToOffset({ offset: 0, animated: true });
  };
  const retry = useCallback((m: LocalMessage) => void resend(m).then(refused), [resend, refused]);

  const agent = agentOf(messages);
  const noMessages = !messages.length;
  const failed = chat.failed && !chat.loaded;
  const loading = !chat.loaded && !failed;
  const subtitle = failed || loading ? t("spSupport")
    : typing !== null ? (typing ? t("chatTypingName", { name: typing }) : t("chatTyping"))
      : !chat.connected ? t("chatConnecting")
        : agent ? `${agent} · ${t("spSupport")}` : t("spLiveChat");

  const renderRow = useCallback(({ item }: { item: Row }) => {
    if (item.type === "message")
      return (
        <MessageBubble message={item.message} first={item.first} last={item.last} myId="" showSender canReply={false} highlighted={false} now={now}
          onReply={none} onRetry={retry} onQuote={none} onReactions={none} onPhoto={none} onLocation={none} />
      );
    if (item.type !== "day") return null;
    return (
      <View style={{ alignItems: "center", marginVertical: 12 }}>
        <View style={{ backgroundColor: d.tealTint, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 4 }}>
          <AppText variant="caption" weight="semibold" style={{ color: d.text2 }}>{dayName(item.day, now, t, lang)}</AppText>
        </View>
      </View>
    );
  }, [d, t, lang, now, retry]);

  // Under the newest message
  const end = (
    <View>
      {typing !== null ? (
        <View testID="help-chat-typing" accessible accessibilityLabel={typing ? t("chatTypingName", { name: typing }) : t("chatTyping")}
          style={{ flexDirection: "row", gap: 5, alignSelf: "flex-start", marginHorizontal: 12, marginTop: 8, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18, borderBottomLeftRadius: 5, borderWidth: 1, borderColor: d.borderSoft, backgroundColor: d.surface }}>
          {[1, 0.65, 0.35].map((opacity) => <View key={opacity} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: d.teal, opacity }} />)}
        </View>
      ) : null}
      {chat.resolved ? (
        <View testID="help-chat-resolved" accessibilityLiveRegion="polite" style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 11, margin: 12, marginTop: 16, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: d.okBorder, backgroundColor: d.okBg }}>
          <Icon name="checkmark-circle-outline" size={21} color={d.okIcon} />
          <View style={{ flex: 1 }}>
            <AppText variant="body" weight="semibold" style={{ color: d.okText, textAlign: isRTL ? "right" : "left" }}>{t("spResolved")}</AppText>
            <AppText variant="label" weight="regular" style={{ color: d.okText, textAlign: isRTL ? "right" : "left" }}>{t("spResolvedBody")}</AppText>
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView testID="help-chat" style={{ flex: 1, backgroundColor: d.canvas }} behavior="padding" enabled={Platform.OS === "ios" || keyboard}>
      <ChatHeader name={t("supportCallAgent")} photo="" online={false} subtitle={subtitle} active={!failed && !loading} muted={false} onBack={onBack} onCall={failed ? null : onCall} onMenu={null}
        avatar={
          <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: d.tealTint }}>
            <Icon name="headset-outline" size={22} color={d.teal} />
          </View>
        } />
      {failed && noMessages ? (
        <View testID="help-chat-failed" style={{ flex: 1, justifyContent: "center", padding: 24 }}>
          <SettingsFailed title={t("spLoadFailed")} body={t("spLoadFailedBody")} onRetry={() => void chat.load()} />
        </View>
      ) : loading && noMessages ? (
        <View testID="help-chat-loading" accessibilityLabel={t("loading")} style={{ flex: 1, justifyContent: "flex-end", padding: 14, gap: 12 }}>
          {[230, 180, 250, 150].map((w, i) => (
            <View key={w} style={{ alignSelf: i % 2 ? "flex-start" : "flex-end" }}><Skeleton width={w} height={i % 3 ? 46 : 64} radius={18} /></View>
          ))}
        </View>
      ) : noMessages ? (
        <ScrollView testID="help-chat-new" keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 12, gap: 8 }}>
          <Card style={{ alignItems: "center", padding: 22, borderRadius: 20, marginBottom: 6 }}>
            <View style={{ width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: d.tealTint }}>
              <Icon name="headset-outline" size={30} color={d.teal} />
            </View>
            <AppText variant="h3" accessibilityRole="header" style={{ color: d.ink, textAlign: "center", marginTop: 14 }}>{t("spHowHelp")}</AppText>
            <AppText variant="body" style={{ color: d.text2, textAlign: "center", marginTop: 4 }}>{t("spPickQuestion")}</AppText>
          </Card>
          {questions.map((q) => (
            <Pressable key={q} onPress={() => send(q)} accessibilityRole="button" accessibilityHint={t("chatSuggestions")}
              style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", paddingHorizontal: 18, paddingVertical: 10, borderRadius: 24, borderWidth: 1, borderColor: d.border, backgroundColor: pressed ? d.canvasAlt : d.surface })}>
              <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: isRTL ? "right" : "left" }}>{q}</AppText>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <FlatList
          ref={list}
          testID="help-chat-messages"
          style={{ flex: 1 }}
          data={rows}
          inverted
          keyExtractor={(r) => r.key}
          renderItem={renderRow}
          ListHeaderComponent={end}
          contentContainerStyle={{ paddingTop: 10, paddingBottom: 6 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          // Reading older messages stays put when a new one arrives; at the end it follows
          maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 120 }}
        />
      )}
      {failed && noMessages ? null : (
        <Composer myId="" maxLength={HELP_CHAT_MAX} bottom={keyboard ? 8 : Math.max(insets.bottom, 8)} reply={null} editing={null} saving={false}
          suggestions={noMessages ? [] : questions} suggestionsHidden={suggestionsHidden} onHideSuggestions={setSuggestionsHidden} onSuggestion={send}
          onSend={send} onSaveEdit={none} onCancel={none} onTyping={chat.sayTyping} />
      )}
    </KeyboardAvoidingView>
  );
}
