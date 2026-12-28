import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Platform, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppText from "../AppText";
import Icon from "../Icon";
import LifecycleButton from "../LifecycleButton";
import Skeleton from "../Skeleton";
import ChatHeader from "./ChatHeader";
import Composer, { type ComposerHandle } from "./Composer";
import ContextCard from "./ContextCard";
import ConversationSheets, { isMuted, type Sheet } from "./ConversationSheets";
import LocationSheet from "./LocationSheet";
import MessageBubble from "./MessageBubble";
import { PhotoPreview, PhotoViewer } from "./PhotoScreens";
import ReportSheet from "./ReportSheet";
import UndoBar from "./UndoBar";
import { dayName, RoundButton } from "./parts";
import { apiError } from "../../api/client";
import type { NewLocation, PhotoFile } from "../../api/chats";
import { contextRoute, writeBlockKey } from "../../chat/conversationModel";
import { chatClock, chatDateTime, contextView, requestRoute, stepText, suggestionsFor } from "../../chat/context";
import { useLiveShares } from "../../chat/liveShare";
import { ms, rowsOf, type LocalMessage, type Row } from "../../chat/model";
import { offerUndo } from "../../chat/undo";
import { useConversation, type Failure } from "../../chat/useConversation";
import { useAlert } from "../../context/AlertContext";
import { useAuth } from "../../context/AuthContext";
import { useFeatureFlag } from "../../context/FeatureFlagContext";
import { useSocket } from "../../context/SocketContext";
import { useNow } from "../../hooks/useNow";
import { useChatText } from "../../i18n/chatTranslations";
import { openAppSettings } from "../../services/permissionService";
import { useDesign } from "../../theme/redesign";
import { startVoiceCall } from "../../utils/callActions";
import { lang as langOf, pktKey } from "../../utils/lifecycleTime";
import { useShownName } from "../../hooks/useShownName";

const MAX_PHOTO = 5 * 1024 * 1024;
const HIDDEN_KEY = "chat_suggestions_hidden";
/** After a deadline, the server needs a moment to move the request on. */
const AFTER_DEADLINE_MS = 2000;

// The one conversation screen of the app: donor and seeker, and a person and a blood
// bank, ambulance service or hospital, from either side. `chatKey` says which
// conversation; who I am in it and what is allowed come from the server.
export default function ConversationScreen({ chatKey, name, photo }: { chatKey: string; /** Known before the chat loads. */ name?: string; photo?: string }) {
  const d = useDesign();
  const shown = useShownName();
  const { t, isRTL, language } = useChatText();
  const lang = langOf(language);
  const router = useRouter();
  const alert = useAlert();
  const socket = useSocket();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const myId = user?.userId ? String(user.userId) : "";
  const callingOn = useFeatureFlag("voice_calling");
  const chat = useConversation(chatKey);
  const { conversation: c, messages, actions, unreadMark } = chat;
  const now = useNow() + chat.clockOffset;
  const liveShares = useLiveShares();

  const [keyboard, setKeyboard] = useState(false);
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [reply, setReply] = useState<LocalMessage | null>(null);
  const [editing, setEditing] = useState<LocalMessage | null>(null);
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState<PhotoFile | null>(null);
  const [viewing, setViewing] = useState<LocalMessage | null>(null);
  const [locating, setLocating] = useState(false);
  const [report, setReport] = useState<{ messageId: string | null } | null>(null);
  const [marked, setMarked] = useState<string | null>(null);
  const [jumpTo, setJumpTo] = useState<string | null>(null);
  const [away, setAway] = useState(false);
  const [suggestionsHidden, setSuggestionsHidden] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const list = useRef<FlatList<Row>>(null);
  const markTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The composer's bottom space and the keyboard padding follow one flag, so they never
  // both apply (Android can keep a leftover inset after the keyboard closes).
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const up = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboard(true));
    const down = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(false));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);
  useEffect(() => () => void (markTimer.current && clearTimeout(markTimer.current)), []);

  const hiddenList = async (): Promise<string[]> => {
    try {
      return JSON.parse((await AsyncStorage.getItem(HIDDEN_KEY)) || "[]");
    } catch {
      return [];
    }
  };
  useEffect(() => {
    void hiddenList().then((keys) => setSuggestionsHidden(keys.includes(chatKey)));
  }, [chatKey]);
  const hideSuggestions = async (hidden: boolean) => {
    setSuggestionsHidden(hidden);
    const others = (await hiddenList()).filter((k) => k !== chatKey);
    AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden ? [chatKey, ...others].slice(0, 100) : others)).catch(() => {});
  };

  const view = useMemo(() => (c ? contextView(c, now, t, lang) : null), [c, now, t, lang]);
  const { reload } = chat;
  // When a deadline passes, ask the server what happened instead of guessing
  const refreshAt = view?.refreshAt ?? null;
  useEffect(() => {
    if (!refreshAt) return;
    const wait = refreshAt - (Date.now() + chat.clockOffset) + AFTER_DEADLINE_MS;
    if (wait > 24 * 3600 * 1000) return; // it is loaded again long before
    const timer = setTimeout(() => void reload(), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [refreshAt, chat.clockOffset, reload]);

  // What I may write can end while I am replying or editing
  const writable = !!c?.access.write;
  const stopComposing = useCallback(() => {
    setReply(null);
    setEditing((e) => {
      if (e) composer.current?.setText("");
      return null;
    });
  }, []);
  useEffect(() => {
    if (!writable) stopComposing();
  }, [writable, stopComposing]);

  const rows = useMemo(() => rowsOf(messages, c?.context.timeline ?? [], { hasMore: chat.hasOlder, unread: unreadMark }), [messages, c?.context.timeline, chat.hasOlder, unreadMark]);
  const suggestions = useMemo(() => (c && chat.loaded ? suggestionsFor(c, messages, now, t, lang) : []), [c, chat.loaded, messages, now, t, lang]);

  const failed = useCallback((err: unknown) => alert(t("chatFailed"), apiError(err).message), [alert, t]);
  const refused = useCallback((f: Failure | null) => f?.message && f.status && f.status < 500 && alert(t("chatFailed"), f.message), [alert, t]);
  const toEnd = () => list.current?.scrollToOffset({ offset: 0, animated: true });

  const send = (body: { text?: string; file?: PhotoFile; location?: NewLocation }) => {
    void actions.send({ ...body, replyTo: reply }).then(refused);
    setReply(null);
    toEnd();
  };
  const saveEdit = async (text: string) => {
    if (!editing || saving) return;
    if (text === editing.text) return stopComposing();
    setSaving(true);
    try {
      await actions.edit(editing, text);
      stopComposing();
    } catch (err) {
      failed(err);
    } finally {
      setSaving(false);
    }
  };
  const startReply = useCallback((m: LocalMessage) => {
    stopComposing();
    setReply(m);
    composer.current?.focus();
  }, [stopComposing]);
  const startEdit = (m: LocalMessage) => {
    setReply(null);
    setEditing(m);
    composer.current?.setText(m.text);
    // After the sheet has closed, or it takes the focus back
    setTimeout(() => composer.current?.focus(), 350);
  };

  const pickPhoto = async (from: "library" | "camera") => {
    const camera = from === "camera";
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted")
      return alert(t(camera ? "chatCameraAccess" : "chatPhotoAccess"), t(camera ? "chatCameraAccessBody" : "chatPhotoAccessBody"), [{ text: t("cancel"), style: "cancel" }, { text: t("chatOpenSettings"), onPress: openAppSettings }]);
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6, exif: false };
    const result = await (camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options)).catch(() => null);
    const asset = result?.assets?.[0];
    if (!asset) return;
    if ((asset.fileSize ?? 0) > MAX_PHOTO) return alert(t("chatFailed"), t("chatPhotoTooBig"));
    setPicked({ uri: asset.uri, mimeType: asset.mimeType || "image/jpeg", width: asset.width, height: asset.height });
  };

  // ---- jump to a quoted message --------------------------------------------------------
  const { reach } = chat;
  const jump = useCallback((id: string) => void reach(id).then((found) => found && setJumpTo(id)), [reach]);
  useEffect(() => {
    if (!jumpTo) return;
    const index = rows.findIndex((r) => r.type === "message" && r.message.id === jumpTo);
    if (index < 0) return;
    setJumpTo(null);
    setMarked(jumpTo);
    list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
    if (markTimer.current) clearTimeout(markTimer.current);
    markTimer.current = setTimeout(() => setMarked(null), 1800);
  }, [jumpTo, rows]);

  const openLocation = useCallback(
    (m: LocalMessage) => {
      if (!m.location) return;
      router.push({
        pathname: "/chat/shared-location",
        params: { chatKey, messageId: m.id, latitude: String(m.location.latitude), longitude: String(m.location.longitude), label: m.location.label, isLive: m.location.isLive && ms(m.location.expiresAt) > Date.now() ? "1" : "0", expiresAt: m.location.expiresAt ?? "", mine: m.from === "me" ? "1" : "0" },
      } as any);
    },
    [router, chatKey],
  );
  const openMenu = useCallback((message: LocalMessage) => setSheet({ kind: "message", message }), []);
  const showReactions = useCallback((message: LocalMessage) => setSheet({ kind: "reactions", message }), []);
  const { retry: retrySend } = actions;
  const retry = useCallback((m: LocalMessage) => void retrySend(m).then(refused), [retrySend, refused]);

  const service = c?.context.type === "service" ? c.context : null;
  const target = c ? (service ? contextRoute(service.path) : requestRoute(c)) : null;
  const openRequest = target ? () => router.push(target as any) : null;
  const call = c?.call ?? null;
  const startCall = callingOn && call && c ? () => startVoiceCall(socket, router, { requestId: call.requestId, toUserId: call.userId, toUserName: c.other.name, fromName: c.me.name }) : null;

  const presence = c?.other.presence ?? null;
  const seen = ms(presence?.lastSeen);
  const role = c ? t(`chatRole_${c.other.role}`) : "";
  const subtitle = chat.typing !== null
    ? service && chat.typing ? t("chatTypingName", { name: chat.typing }) : t("chatTyping")
    : !chat.connected && c
      ? t("chatConnecting")
      : presence?.online
        ? t("chatOnline")
        : presence && seen
          ? pktKey(seen) === pktKey(now)
            ? t("chatLastSeenToday", { time: chatClock(seen, lang) })
            : pktKey(seen) === pktKey(now - 24 * 3600 * 1000)
              ? t("chatLastSeenYesterday", { time: chatClock(seen, lang) })
              : t("chatLastSeenOn", { date: dayName(pktKey(seen), now, t, lang) })
          : presence ? t("chatOffline1") : role;

  // My live shares in this chat: the ones this phone sends, and any other still running
  const liveMine = messages.find((m) => m.from === "me" && !m.local && m.location?.isLive && ms(m.location.expiresAt) > now) ?? null;
  const liveUntil = liveMine ? ms(liveMine.location?.expiresAt) : (liveShares.find((s) => s.key === chatKey)?.until ?? 0);
  const liveId = liveMine?.id ?? liveShares.find((s) => s.key === chatKey)?.messageId ?? null;

  const renderRow = useCallback(
    ({ item }: { item: Row }) => {
      if (item.type === "message") {
        const m = item.message;
        return (
          <MessageBubble message={m} first={item.first} last={item.last} myId={myId} showSender={!!service} canReply={writable && m.type !== "deleted"} highlighted={marked === m.id} now={now}
            onReply={startReply} onMenu={openMenu} onRetry={retry} onQuote={jump} onReactions={showReactions} onPhoto={setViewing} onLocation={openLocation} />
        );
      }
      if (item.type === "unread")
        return (
          <View testID="chat-unread-line" style={{ alignItems: "center", marginVertical: 10, paddingVertical: 5, backgroundColor: d.tealTint }}>
            <AppText variant="caption" weight="semibold" style={{ color: d.dark ? d.ink : "#075A4B" }}>{t("chatUnreadLine", { n: item.count })}</AppText>
          </View>
        );
      return (
        <View style={{ alignItems: "center", marginVertical: item.type === "day" ? 12 : 8, paddingHorizontal: 24 }}>
          <View style={{ backgroundColor: item.type === "day" ? d.surface : d.infoBg, borderRadius: 12, borderWidth: 1, borderColor: item.type === "day" ? d.border : d.infoBorder, paddingHorizontal: 12, paddingVertical: 4 }}>
            <AppText variant="caption" style={{ color: item.type === "day" ? d.text2 : d.infoText, textAlign: "center" }}>
              {item.type === "day" ? dayName(item.day, now, t, lang) : c ? t("chatStep", { status: stepText(c, item.status, t), time: chatClock(ms(item.at), lang) }) : ""}
            </AppText>
          </View>
        </View>
      );
    },
    // `service` only says whether senders are named
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d, t, lang, now, myId, writable, marked, !!service, c, startReply, openMenu, retry, jump, showReactions, openLocation],
  );

  const gone = chat.failure && (chat.failure.status === 403 || chat.failure.status === 404);
  const block = c?.access.block ?? null;
  const blockText = !c ? "" : ({ ACCOUNT_DELETED: t("chatAccountDeleted"), UNAVAILABLE: t("chatUnavailable"), PAUSED: t("chatPaused"), ENDED: t("chatEnded"), CHAT_MUTED: c.access.text || t("chatRestricted") } as Record<string, string>)[block ?? ""] ?? (service ? t(writeBlockKey(block) ?? "chatClosed") : t("chatClosed"));

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: d.canvas }} behavior="padding" enabled={Platform.OS === "ios" || keyboard}>
      <ChatHeader name={c?.other.name || name || ""} photo={c?.other.photo || photo || ""} online={!!presence?.online} subtitle={subtitle} active={chat.typing !== null || !!presence?.online} muted={!!c && isMuted(c.state, now)}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/chats" as any))} onCall={startCall} onMenu={c ? () => { Keyboard.dismiss(); setSheet({ kind: "menu" }); } : null} />
      {c && view ? (
        <>
          <ContextCard view={view} open={open} onToggle={() => setOpen((o) => !o)} onOpenRequest={openRequest} />
          {liveId && liveUntil > now ? (
            <View testID="chat-live-banner" style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 10, backgroundColor: d.redTint, paddingLeft: 14, paddingRight: 6 }}>
              <Icon name="navigate" size={18} color={d.red} />
              <AppText variant="bodySmall" weight="medium" style={{ color: d.ink, flex: 1, textAlign: isRTL ? "right" : "left" }}>{t("chatLiveBanner", { time: chatClock(liveUntil, lang) })}</AppText>
              <LifecycleButton kind="ending" label={t("chatLiveStop")} onPress={() => actions.stopLive(liveId).catch(failed)} style={{ marginVertical: 5 }} />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <FlatList
              ref={list}
              testID="chat-messages"
              data={rows}
              inverted={rows.length > 0}
              keyExtractor={(r) => r.key}
              renderItem={renderRow}
              contentContainerStyle={rows.length ? { paddingTop: 10, paddingBottom: 6 } : { flexGrow: 1, justifyContent: "center" }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              onEndReached={chat.loadOlder}
              onEndReachedThreshold={0.6}
              initialNumToRender={18}
              windowSize={11}
              // Reading older messages stays put when a new one arrives; at the end it follows
              maintainVisibleContentPosition={rows.length ? { minIndexForVisible: 0, autoscrollToTopThreshold: 120 } : undefined}
              onScroll={(e) => setAway(rows.length > 0 && e.nativeEvent.contentOffset.y > 400)}
              scrollEventThrottle={100}
              onScrollToIndexFailed={(info) => {
                list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
                setTimeout(() => list.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 }), 120);
              }}
              ListFooterComponent={
                rows.length ? (
                  chat.loadingOlder ? <ActivityIndicator color={d.teal} style={{ marginVertical: 14 }} /> : chat.hasOlder ? <View style={{ height: 30 }} /> : (
                    <AppText variant="caption" style={{ color: d.text2, textAlign: "center", marginHorizontal: 34, marginTop: 12, marginBottom: 4 }}>{t("chatPrivacyNote")}</AppText>
                  )
                ) : null
              }
              ListEmptyComponent={
                chat.loaded ? (
                  <View style={{ alignItems: "center", paddingHorizontal: 34, gap: 8 }}>
                    <Icon name={block === "PAUSED" ? "pause-circle-outline" : "chatbubbles-outline"} size={42} color={d.muted} />
                    {writable ? <AppText variant="body" weight="medium" style={{ color: d.ink, textAlign: "center" }}>{t("chatStart")}</AppText> : null}
                    {c.access.read ? <AppText variant="bodySmall" style={{ color: d.text2, textAlign: "center" }}>{t("chatPrivacyNote")}</AppText> : null}
                  </View>
                ) : (
                  <ActivityIndicator color={d.teal} />
                )
              }
            />
            {away ? (
              <View style={{ position: "absolute", bottom: 12, [isRTL ? "left" : "right"]: 12, borderRadius: 22, elevation: 3, backgroundColor: d.surface }}>
                <RoundButton icon="chevron-down" label={t("chatNewBelow")} onPress={toEnd} color={d.teal} />
              </View>
            ) : null}
            <UndoBar only={chatKey} bottom={10} onUndone={() => void reload()} />
          </View>
          {writable ? (
            <Composer ref={composer} myId={myId} maxLength={c.limits.textMax} bottom={keyboard ? 8 : Math.max(insets.bottom, 8)} reply={reply} editing={editing} saving={saving}
              suggestions={suggestions} suggestionsHidden={suggestionsHidden} onHideSuggestions={hideSuggestions} onSuggestion={(text) => send({ text })}
              onSend={(text) => send({ text })} onSaveEdit={saveEdit} onCancel={stopComposing} onTyping={chat.sayTyping}
              onAttach={() => { Keyboard.dismiss(); setSheet({ kind: "attach" }); }} />
          ) : (
            <View testID="chat-closed" accessibilityLiveRegion="polite" style={{ backgroundColor: d.surface, borderTopWidth: 1, borderColor: d.border, paddingHorizontal: 18, paddingTop: 14, paddingBottom: Math.max(insets.bottom, 14), gap: 10 }}>
              {c.blockedByMe ? (
                <>
                  <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: "center" }}>{t("chatBlockedTitle", { name: c.other.name })}</AppText>
                  <AppText variant="bodySmall" style={{ color: d.text2, textAlign: "center" }}>{t("chatBlockedBody")}</AppText>
                  <LifecycleButton testID="chat-unblock-bar" kind="primary" label={t("chatUnblockAction")} onPress={() => actions.setBlocked(false).catch(failed)} />
                </>
              ) : (
                <AppText variant="bodySmall" style={{ color: d.text2, textAlign: "center" }}>{blockText}</AppText>
              )}
            </View>
          )}
        </>
      ) : chat.failure ? (
        <View testID="chat-failed" style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12 }}>
          <Icon name={gone ? "lock-closed-outline" : "cloud-offline-outline"} size={42} color={d.muted} />
          <AppText variant="h4" style={{ color: d.ink, textAlign: "center" }}>{t(gone ? "chatGone" : "chatLoadFailed")}</AppText>
          <AppText variant="body" style={{ color: d.text2, textAlign: "center" }}>{(gone && chat.failure.message) || t(gone ? "chatClosed" : "chatListFailedBody")}</AppText>
          {gone ? null : <LifecycleButton kind="primary" label={t("tryAgain")} onPress={reload} />}
        </View>
      ) : (
        <View accessibilityLabel={t("loading")} style={{ flex: 1, justifyContent: "flex-end", padding: 14, gap: 12 }}>
          {[180, 240, 140, 210].map((w, i) => (
            <View key={w} style={{ alignSelf: i % 2 ? "flex-end" : "flex-start" }}><Skeleton width={w} height={44} radius={16} /></View>
          ))}
        </View>
      )}

      {c ? (
        <ConversationSheets sheet={sheet} conversation={c} now={now} myId={myId} onSheet={setSheet}
          act={{
            reply: startReply,
            edit: startEdit,
            retry,
            discard: actions.discard,
            report: (m) => setReport({ messageId: m?.id ?? null }),
            openRequest,
            photo: (from) => void pickPhoto(from),
            location: () => setLocating(true),
            react: actions.react,
            deleteForMe: actions.deleteForMe,
            deleteForEveryone: actions.deleteForEveryone,
            mute: actions.mute,
            setBlocked: actions.setBlocked,
            clear: async () => {
              await actions.clear();
              offerUndo(chatKey, "cleared");
            },
            remove: async () => {
              await actions.remove();
              offerUndo(chatKey, "removed");
              if (router.canGoBack()) router.back();
              else router.replace("/(tabs)/chats" as any);
            },
          }} />
      ) : null}
      {picked && c ? (
        <PhotoPreview photo={picked} caption={editing ? "" : composer.current?.text() ?? ""} maxLength={c.limits.textMax} onClose={() => setPicked(null)}
          onSend={(text) => {
            composer.current?.setText("");
            setPicked(null);
            send({ file: picked, text });
          }} />
      ) : null}
      {viewing ? <PhotoViewer message={viewing} title={`${viewing.from === "me" ? t("chatYou") : shown(viewing.senderName)} · ${chatDateTime(viewing.createdAt, now, lang)}`} onClose={() => setViewing(null)} /> : null}
      {locating && c ? (
        <LocationSheet canLive={c.canShareLive} onClose={() => setLocating(false)}
          branch={service?.branchLocation && chatKey[0] === "o" ? { ...service.branchLocation, name: [service.branch.name, service.branch.city].filter(Boolean).join(", ") } : null}
          onSend={(location) => {
            setLocating(false);
            send({ location });
          }} />
      ) : null}
      <ReportSheet visible={!!report} title={t(report?.messageId ? "chatReport" : "chatReportPerson")} onClose={() => setReport(null)}
        onSubmit={async (reason, note) => {
          await actions.report(report?.messageId ?? null, reason, note).catch((err) => {
            throw new Error(apiError(err).message);
          });
          setReport(null);
          const mayBlock = c?.canBlock && !c.blockedByMe;
          alert(t("chatReportedTitle"), t("chatReportedBody"), mayBlock ? [{ text: t("chatClose"), style: "cancel" }, { text: t("chatBlock", { name: c.other.name }), onPress: () => setSheet({ kind: "block" }) }] : undefined);
        }} />
    </KeyboardAvoidingView>
  );
}
