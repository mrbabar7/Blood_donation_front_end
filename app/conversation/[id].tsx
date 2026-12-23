import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, FlatList, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform, Linking, ActivityIndicator } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import RequireAuth from "../../src/components/RequireAuth";
import { Card, DetailHeader, SmallButton, StatusPill } from "../../src/components/DesignKit";
import Skeleton from "../../src/components/Skeleton";
import Icon from "../../src/components/Icon";
import ReportSheet from "../../src/components/chat/ReportSheet";
import ConversationImage from "../../src/components/chat/ConversationImage";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { useAlert } from "../../src/context/AlertContext";
import { useSocket } from "../../src/context/SocketContext";
import { useAuth } from "../../src/context/AuthContext";
import { useOrgText, OrgTextKey } from "../../src/i18n/organizationTranslations";
import { conversationsApi, ConversationView, ReportReason, Side } from "../../src/api/conversations";
import { errorCode, errorMessage, formatWhen } from "../../src/organizations/wizard";
import { reservationMeta } from "../../src/organizations/workspace";
import { tripMeta, tripStatusKey } from "../../src/organizations/ambulance";
import { careMeta, careStatusKey } from "../../src/organizations/hospital";
import {
  LocalMessage,
  applyReceipt,
  contextRoute,
  mergeMessages,
  newClientId,
  senderRoleKey,
  tickState,
  timeline,
  TimelineItem,
  writeBlockKey,
} from "../../src/chat/conversationModel";

const POLL_MS = 20000;
const TYPING_SHOW_MS = 5000;

/** Status pill and text key for the context's status, by kind. */
function statusView(kind: string, status: string): { kind: "ok" | "warn" | "neutral"; icon: any; key: string } {
  if (kind === "ambulance_trip") return { ...tripMeta(status as any), key: tripStatusKey(status) };
  if (kind === "hospital_request") return { ...careMeta(status as any), key: careStatusKey(status) };
  const m = reservationMeta(status);
  return { kind: m.kind, icon: m.icon, key: m.labelKey };
}

// One conversation between a person and a verified organization about a reservation,
// an ambulance trip or a hospital request. Both sides use this screen: `as=org` opens it
// as the organization's staff. Messages arrive live; the list also refreshes every 20
// seconds in case the connection dropped. Status changes of the request appear as lines
// in the conversation.
function ConversationScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const socket = useSocket();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ id: string; as?: string }>();
  const id = String(params.id);
  const as: Side | null = params.as === "org" ? "org" : params.as === "user" ? "user" : null;
  const [conv, setConv] = useState<ConversationView | null>(null);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [typingName, setTypingName] = useState<string | null>(null);
  const [report, setReport] = useState<{ messageId: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);
  const readPending = useRef(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const side: Side = conv?.side ?? as ?? "user";

  const markRead = useCallback(() => {
    if (readPending.current) return;
    readPending.current = true;
    conversationsApi
      .read(id, as)
      .catch(() => {})
      .finally(() => {
        readPending.current = false;
      });
  }, [id, as]);

  const load = useCallback(async () => {
    try {
      const [c, page] = await Promise.all([conversationsApi.get(id, as), conversationsApi.messages(id, as)]);
      setConv(c);
      setMessages((prev) => mergeMessages(prev, page.items));
      setHasMore((h) => (messagesLoadedOnce.current ? h : page.hasMore));
      messagesLoadedOnce.current = true;
      setFailed(null);
      if (c.unread > 0 || page.items.some((m) => m.side !== c.side && !m.readAt)) markRead();
    } catch (err) {
      const code = errorCode(err);
      setFailed(code === "NOT_FOUND" ? "convNotFound" : code === "BLOCKED" ? "convBlockedStaff" : "convCouldntLoad");
    }
  }, [id, as, markRead]);
  const messagesLoadedOnce = useRef(false);

  useFocusEffect(
    useCallback(() => {
      load();
      const poll = setInterval(load, POLL_MS);
      return () => clearInterval(poll);
    }, [load]),
  );

  // Live events for this conversation.
  useEffect(() => {
    if (!socket) return;
    const onMessage = (p: any) => {
      if (p?.conversationId !== id || !p.message) return;
      setMessages((prev) => mergeMessages(prev, [p.message]));
      if (p.message.side !== side) {
        setTypingName(null);
        markRead();
      }
    };
    const onRead = (p: any) => {
      if (p?.conversationId !== id || p.side === side) return;
      setMessages((prev) => applyReceipt(prev, side, "read", p.at));
      setConv((c) => (c ? { ...c, otherReadAt: p.at, otherReadByName: p.byName || c.otherReadByName } : c));
    };
    const onDelivered = (p: any) => {
      if (p?.conversationId !== id || p.side !== side) return;
      setMessages((prev) => applyReceipt(prev, side, "delivered", p.at));
    };
    const onTyping = (p: any) => {
      if (p?.conversationId !== id || p.side === side) return;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (!p.typing) return setTypingName(null);
      setTypingName(p.name || "");
      typingTimer.current = setTimeout(() => setTypingName(null), TYPING_SHOW_MS);
    };
    const onWithdrawn = (p: any) => {
      if (p?.conversationId !== id || !p.message) return;
      setMessages((prev) => mergeMessages(prev, [p.message]));
    };
    socket.on("conv:message", onMessage);
    socket.on("conv:read", onRead);
    socket.on("conv:delivered", onDelivered);
    socket.on("conv:typing", onTyping);
    socket.on("conv:withdrawn", onWithdrawn);
    return () => {
      socket.off("conv:message", onMessage);
      socket.off("conv:read", onRead);
      socket.off("conv:delivered", onDelivered);
      socket.off("conv:typing", onTyping);
      socket.off("conv:withdrawn", onWithdrawn);
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [socket, id, side, markRead]);

  const emitTyping = (typing: boolean) => {
    if (!socket || !conv?.canWrite) return;
    const now = Date.now();
    if (typing && now - lastTypingSent.current < 2500) return;
    lastTypingSent.current = typing ? now : 0;
    socket.emit("conv:typing", { conversationId: id, typing });
  };

  const localMessage = (clientId: string, over: Partial<LocalMessage>): LocalMessage => ({
    id: `local-${clientId}`,
    conversationId: id,
    clientId,
    side,
    senderId: String(user?.userId ?? "me"),
    senderName: "",
    senderRole: "",
    branchName: "",
    type: "text",
    text: "",
    image: null,
    location: null,
    createdAt: new Date().toISOString(),
    deliveredAt: null,
    readAt: null,
    withdrawn: false,
    local: "sending",
    ...over,
  });

  const handleSendError = (clientId: string, err: unknown) => {
    const code = errorCode(err);
    setMessages((prev) => prev.map((m) => (m.clientId === clientId && m.local ? { ...m, local: "failed" } : m)));
    if (code && ["VIEW_ONLY", "ORGANIZATION_SUSPENDED", "CLOSED", "BLOCKED", "CHAT_MUTED", "CLOSED_BY_PLATFORM", "LOCATION_NOT_ALLOWED"].includes(code)) {
      load();
      alert(t("convCouldntSend"), errorMessage(err, t("tryAgain")));
    }
  };

  // Sending keeps the clientId, so tapping a failed message resends the same one.
  const deliverText = async (clientId: string, body: string) => {
    try {
      const saved = await conversationsApi.sendText(id, as, clientId, body);
      setMessages((prev) => mergeMessages(prev.filter((m) => !(m.local && m.clientId === clientId)), [saved]));
    } catch (err) {
      handleSendError(clientId, err);
    }
  };

  const sendText = () => {
    const body = text.trim();
    if (!body || !conv?.canWrite) return;
    const clientId = newClientId();
    setText("");
    emitTyping(false);
    setMessages((prev) => mergeMessages(prev, [localMessage(clientId, { text: body })]));
    deliverText(clientId, body);
  };

  const retry = (m: LocalMessage) => {
    if (m.local !== "failed") return;
    setMessages((prev) => prev.map((x) => (x.clientId === m.clientId ? { ...x, local: "sending" } : x)));
    if (m.type === "text") deliverText(m.clientId, m.text);
    else if (m.type === "location" && m.location) deliverLocation(m.clientId, m.location);
    else if (m.type === "image" && m.localUri) deliverImage(m.clientId, { uri: m.localUri, mimeType: "image/jpeg" }, m.text);
  };

  const deliverImage = async (clientId: string, file: { uri: string; mimeType: string; width?: number; height?: number }, caption: string) => {
    try {
      const saved = await conversationsApi.sendImage(id, as, clientId, file, caption);
      setMessages((prev) => mergeMessages(prev.filter((m) => !(m.local && m.clientId === clientId)), [saved]));
    } catch (err) {
      handleSendError(clientId, err);
    }
  };

  const pickPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== "granted") return alert(t("convPhotoAccessTitle"), t("convPhotoAccessBody"));
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.6 });
      const asset = result.assets?.[0];
      if (result.canceled || !asset?.uri) return;
      const mimeType = asset.mimeType && /image\/(jpeg|png|webp)/.test(asset.mimeType) ? asset.mimeType : "image/jpeg";
      const clientId = newClientId();
      const caption = text.trim();
      setText("");
      setMessages((prev) =>
        mergeMessages(prev, [localMessage(clientId, { type: "image", text: caption, image: { width: asset.width, height: asset.height, path: "" }, localUri: asset.uri })]),
      );
      deliverImage(clientId, { uri: asset.uri, mimeType, width: asset.width, height: asset.height }, caption);
    } catch (err) {
      alert(t("convCouldntSend"), errorMessage(err, t("tryAgain")));
    }
  };

  const deliverLocation = async (clientId: string, loc: { latitude: number; longitude: number; label?: string }) => {
    try {
      const saved = await conversationsApi.sendLocation(id, as, clientId, loc);
      setMessages((prev) => mergeMessages(prev.filter((m) => !(m.local && m.clientId === clientId)), [saved]));
    } catch (err) {
      handleSendError(clientId, err);
    }
  };

  const shareLocation = async () => {
    if (!conv?.canShareLocation) return;
    const send = (loc: { latitude: number; longitude: number; label: string }) => {
      const clientId = newClientId();
      setMessages((prev) => mergeMessages(prev, [localMessage(clientId, { type: "location", location: loc })]));
      deliverLocation(clientId, loc);
    };
    // Staff share the branch's own location; the requester shares where they are.
    if (side === "org" && conv.branchLocation) {
      return alert(t("convShareLocationTitle"), t("convShareBranchBody", { branch: conv.branch.name }), [
        { text: t("cancel"), style: "cancel" },
        { text: t("convShareBranch"), onPress: () => send({ ...conv.branchLocation!, label: conv.branch.name }) },
      ]);
    }
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") return alert(t("convLocationAccessTitle"), t("convLocationAccessBody"));
      setBusy(true);
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setBusy(false);
      alert(t("convShareLocationTitle"), t("convShareLocationBody"), [
        { text: t("cancel"), style: "cancel" },
        { text: t("convShareNow"), onPress: () => send({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, label: "" }) },
      ]);
    } catch (err) {
      setBusy(false);
      alert(t("convCouldntGetLocation"), errorMessage(err, t("tryAgain")));
    }
  };

  const loadOlder = async () => {
    if (!hasMore || loadingMore) return;
    const oldest = [...messages].reverse().find((m) => !m.local);
    if (!oldest) return;
    setLoadingMore(true);
    try {
      const page = await conversationsApi.messages(id, as, oldest.id);
      setMessages((prev) => mergeMessages(prev, page.items));
      setHasMore(page.hasMore);
    } catch {
      /* the next scroll tries again */
    } finally {
      setLoadingMore(false);
    }
  };

  const onLongPress = (m: LocalMessage) => {
    if (m.local || m.withdrawn) return;
    if (m.side === side) {
      alert(t("convWithdrawTitle"), t("convWithdrawBody"), [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("convWithdraw"),
          style: "destructive",
          onPress: async () => {
            try {
              const saved = await conversationsApi.withdraw(id, as, m.id);
              setMessages((prev) => mergeMessages(prev, [saved]));
            } catch (err) {
              alert(t("convCouldntWithdraw"), errorMessage(err, t("tryAgain")));
            }
          },
        },
      ]);
    } else {
      setReport({ messageId: m.id });
    }
  };

  const submitReport = async (reason: ReportReason, note: string) => {
    try {
      await conversationsApi.report(id, as, { messageId: report?.messageId ?? null, reason, note });
      setReport(null);
      alert(t("convReportedTitle"), t("convReportedBody"));
    } catch (err) {
      throw new Error(errorMessage(err, t("tryAgain")));
    }
  };

  const toggleBlock = () => {
    if (!conv || side !== "user") return;
    const blocked = !!conv.blockedByMe;
    alert(t(blocked ? "convUnblockTitle" : "convBlockTitle", { org: conv.organization.name }), t(blocked ? "convUnblockBody" : "convBlockBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t(blocked ? "convUnblock" : "convBlock"),
        style: blocked ? "default" : "destructive",
        onPress: async () => {
          try {
            if (blocked) await conversationsApi.unblockOrganization(conv.organization.id);
            else await conversationsApi.blockOrganization(conv.organization.id);
            load();
          } catch (err) {
            alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
          }
        },
      },
    ]);
  };

  const openMenu = () => {
    if (!conv) return;
    const items: { text: string; style?: "cancel" | "destructive" | "default"; onPress?: () => void }[] = [];
    const route = contextRoute(conv.context.path);
    if (route) items.push({ text: t("convOpenContext"), onPress: () => router.push(route as any) });
    if (conv.branch.phone && side === "user") items.push({ text: t("convCallBranch"), onPress: () => Linking.openURL(`tel:${conv.branch.phone.replace(/[^\d+]/g, "")}`) });
    items.push({ text: t("convReportConversation"), onPress: () => setReport({ messageId: null }) });
    if (side === "user") items.push({ text: t(conv.blockedByMe ? "convUnblock" : "convBlock"), style: conv.blockedByMe ? "default" : "destructive", onPress: toggleBlock });
    items.push({ text: t("cancel"), style: "cancel" });
    alert(conv.organization.name, undefined, items);
  };

  const items = useMemo(() => timeline(messages, conv?.context.history ?? [], { hasMore }), [messages, conv, hasMore]);

  const eventText = (status: string) => (conv ? t(statusView(conv.kind, status).key) : status);
  const time = (iso: string) => {
    const dt = new Date(iso);
    return Number.isNaN(dt.getTime()) ? "" : `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
  };

  const dayLabel = (day: string) => {
    const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() + 5 * 3600000 - 86400000).toISOString().slice(0, 10);
    if (day === today) return t("convToday");
    if (day === yesterday) return t("convYesterday");
    const dt = new Date(`${day}T12:00:00+05:00`);
    return Number.isNaN(dt.getTime()) ? day : dt.toLocaleDateString(isRTL ? "ur-PK" : "en-PK", { day: "numeric", month: "short", year: "numeric" });
  };

  const renderItem = ({ item }: { item: TimelineItem }) => {
    if (item.type === "day") {
      return <Text style={[styles.dayLine, { color: d.muted }]}>{dayLabel(item.day)}</Text>;
    }
    if (item.type === "event") {
      return (
        <View style={[styles.eventRow, { flexDirection: rowDir }]}>
          <Icon symbol="info" size={14} color={d.muted} />
          <Text style={[styles.event, { color: d.text2 }]}>
            {t("convStatusLine", { status: eventText(item.status), time: time(item.at) })}
          </Text>
        </View>
      );
    }
    const m = item.message;
    const mine = m.side === side;
    const bubbleSide = mine === !isRTL ? "flex-end" : "flex-start";
    const tick = mine ? tickState(m) : null;
    return (
      <View style={{ alignItems: bubbleSide, marginVertical: 3 }}>
        {!mine && m.side === "org" && (
          <Text style={[styles.sender, { color: d.text2, textAlign: align }]}>
            {[m.senderName, t(senderRoleKey(m.senderRole)), m.branchName].filter(Boolean).join(" · ")}
          </Text>
        )}
        <Pressable
          onLongPress={() => onLongPress(m)}
          onPress={() => retry(m)}
          delayLongPress={350}
          accessibilityHint={mine ? t("convHintMine") : t("convHintTheirs")}
          style={[styles.bubble, { backgroundColor: mine ? d.ink : d.surface, borderColor: d.border, maxWidth: "82%" }]}
        >
          {m.withdrawn ? (
            <Text style={[styles.msg, { color: mine ? d.surface : d.muted, fontStyle: "italic", textAlign: align }]}>{t("convWithdrawn")}</Text>
          ) : (
            <>
              {m.type === "image" && m.image && (
                <ConversationImage path={m.local ? "" : conversationsApi.imagePath(m, as)} localUri={m.localUri} width={m.image.width} height={m.image.height} failedText={t("convPhotoUnavailable")} />
              )}
              {m.type === "location" && m.location && (
                <Pressable
                  onPress={() => Linking.openURL(`https://maps.google.com/?q=${m.location!.latitude},${m.location!.longitude}`)}
                  style={[styles.location, { flexDirection: rowDir }]}
                  accessibilityRole="link"
                >
                  <Icon symbol="locationOn" size={18} color={mine ? d.surface : d.red} />
                  <Text style={[styles.msg, { color: mine ? d.surface : d.ink, textDecorationLine: "underline" }]}>{m.location.label || t("convSharedLocation")}</Text>
                </Pressable>
              )}
              {!!m.text && <Text style={[styles.msg, { color: mine ? d.surface : d.ink, textAlign: align, marginTop: m.type !== "text" ? 6 : 0 }]}>{m.text}</Text>}
            </>
          )}
          <View style={[styles.meta, { flexDirection: rowDir }]}>
            <Text style={[styles.metaText, { color: mine ? "rgba(255,255,255,0.7)" : d.muted }]}>{time(m.createdAt)}</Text>
            {tick && (
              <Text style={[styles.metaText, { color: tick === "failed" ? "#FFB4B4" : tick === "read" ? "#8FD3FF" : "rgba(255,255,255,0.7)" }]}>
                {tick === "sending" ? "…" : tick === "failed" ? t("convFailedTap") : tick === "read" ? "✓✓" : tick === "delivered" ? "✓✓" : "✓"}
              </Text>
            )}
          </View>
        </Pressable>
      </View>
    );
  };

  const header = conv ? (
    <View>
      <Card style={styles.contextCard}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.contextTitle, { color: d.ink, textAlign: align }]}>
              {conv.kind === "ambulance_trip" ? t("convKindTrip") : conv.kind === "hospital_request" ? [conv.context.title, conv.context.summary.departmentName].filter(Boolean).join(" · ") : conv.context.title}
            </Text>
            <Text style={[styles.small, { color: d.text2, textAlign: align }]}>{[conv.branch.name, conv.branch.city].filter(Boolean).join(", ")}</Text>
          </View>
          <StatusPill {...(() => { const s = statusView(conv.kind, conv.context.status); return { kind: s.kind, icon: s.icon, label: t(s.key) }; })()} />
        </View>
        {conv.kind === "bloodbank_reservation" && conv.context.summary.holdUntil && conv.context.status === "confirmed" ? (
          <Text style={[styles.small, { color: d.ink, textAlign: align }]}>{t("convHeldUntil", { when: formatWhen(conv.context.summary.holdUntil) })}</Text>
        ) : null}
        {conv.kind === "ambulance_trip" && conv.context.summary.vehicle ? (
          <Text style={[styles.small, { color: d.ink, textAlign: align }]}>
            {[conv.context.summary.vehicle, conv.context.summary.driverName, conv.context.summary.etaMinutes ? t("convEta", { n: conv.context.summary.etaMinutes }) : ""].filter(Boolean).join(" · ")}
          </Text>
        ) : null}
        {conv.kind === "hospital_request" && conv.context.summary.scheduledAt ? (
          <Text style={[styles.small, { color: d.ink, textAlign: align }]}>{t("convBookedFor", { when: formatWhen(conv.context.summary.scheduledAt) })}</Text>
        ) : null}
        {contextRoute(conv.context.path) && (
          <SmallButton label={t("convOpenContext")} height={32} style={{ alignSelf: isRTL ? "flex-end" : "flex-start", marginTop: 10 }} onPress={() => router.push(contextRoute(conv.context.path) as any)} />
        )}
      </Card>
      <Text style={[styles.privacy, { color: d.muted, textAlign: "center" }]}>{t(side === "user" ? "convPrivacyUser" : "convPrivacyOrg")}</Text>
    </View>
  ) : null;

  const blockKey = conv && !conv.canWrite ? writeBlockKey(conv.writeBlock) : null;
  const title = conv ? (side === "user" ? conv.organization.name : conv.requester?.name || t("convRoleRequester")) : t("convTitle");
  const subtitle = conv
    ? side === "user"
      ? [conv.organization.verified ? t("convVerified") : conv.organization.suspended ? t("convSuspended") : "", conv.branch.name].filter(Boolean).join(" · ")
      : [t(conv.kind === "ambulance_trip" ? "convKindTrip" : conv.kind === "hospital_request" ? "convKindHospital" : "convKindReservation"), conv.branch.name].join(" · ")
    : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader
        title={title}
        subtitle={typingName !== null ? (typingName ? t("convTypingName", { name: typingName }) : t("convTyping")) : subtitle}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/chats"))}
        right={
          conv ? (
            <Pressable onPress={openMenu} accessibilityRole="button" accessibilityLabel={t("convMenu")} hitSlop={10} style={{ padding: 6 }}>
              <Icon name="ellipsis-vertical" size={20} color={d.ink} />
            </Pressable>
          ) : undefined
        }
      />
      {failed && !conv ? (
        <View style={{ padding: 20 }}>
          <Card style={{ padding: 18 }}>
            <Text style={[styles.contextTitle, { color: d.ink, textAlign: align }]}>{t(failed)}</Text>
            {failed === "convCouldntLoad" && <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />}
          </Card>
        </View>
      ) : !conv ? (
        <View style={{ padding: 20 }}>
          <Card style={{ padding: 18 }}>
            <Skeleton width="60%" height={16} />
            <View style={{ height: 10 }} />
            <Skeleton width="40%" height={14} />
          </Card>
        </View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}>
          <FlatList
            data={items}
            inverted
            keyExtractor={(i) => i.key}
            renderItem={renderItem}
            contentContainerStyle={{ padding: 14 }}
            onEndReached={loadOlder}
            onEndReachedThreshold={0.3}
            ListFooterComponent={
              <View>
                {loadingMore ? <ActivityIndicator style={{ marginVertical: 8 }} color={d.muted} /> : null}
                {!hasMore ? header : null}
              </View>
            }
            ListEmptyComponent={null}
            keyboardShouldPersistTaps="handled"
          />
          {messages.length === 0 && conv.canWrite ? (
            <Text style={[styles.privacy, { color: d.text2, textAlign: "center", paddingHorizontal: 20 }]}>{t(side === "user" ? "convEmptyUser" : "convEmptyOrg")}</Text>
          ) : null}
          {blockKey ? (
            <View style={[styles.closed, { borderTopColor: d.border, backgroundColor: d.surface }]}>
              <Text style={[styles.small, { color: d.text2, textAlign: "center" }]}>{t(blockKey)}</Text>
              {conv.writeBlock === "BLOCKED" && side === "user" && conv.blockedByMe ? <SmallButton label={t("convUnblock")} height={32} style={{ alignSelf: "center", marginTop: 8 }} onPress={toggleBlock} /> : null}
            </View>
          ) : (
            <View style={[styles.composer, { flexDirection: rowDir, borderTopColor: d.border, backgroundColor: d.surface }]}>
              <Pressable onPress={pickPhoto} accessibilityRole="button" accessibilityLabel={t("convSendPhoto")} hitSlop={8} style={styles.iconBtn}>
                <Icon name="image-outline" size={22} color={d.text2} />
              </Pressable>
              {conv.canShareLocation && (
                <Pressable onPress={shareLocation} disabled={busy} accessibilityRole="button" accessibilityLabel={t("convShareLocation")} hitSlop={8} style={styles.iconBtn}>
                  {busy ? <ActivityIndicator size="small" color={d.text2} /> : <Icon name="location-outline" size={22} color={d.text2} />}
                </Pressable>
              )}
              <TextInput
                value={text}
                onChangeText={(v) => {
                  setText(v);
                  emitTyping(v.length > 0);
                }}
                onBlur={() => emitTyping(false)}
                placeholder={t("convPlaceholder")}
                placeholderTextColor={d.muted}
                multiline
                maxLength={2000}
                style={[styles.input, { color: d.ink, borderColor: d.border, textAlign: align }]}
                accessibilityLabel={t("convPlaceholder")}
              />
              <Pressable onPress={sendText} disabled={!text.trim()} accessibilityRole="button" accessibilityLabel={t("convSend")} style={[styles.send, { backgroundColor: text.trim() ? d.red : d.border }]}>
                <Icon name={isRTL ? "arrow-back" : "arrow-forward"} size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      )}
      <ReportSheet visible={!!report} title={t(report?.messageId ? "convReportMessage" : "convReportConversation")} onClose={() => setReport(null)} onSubmit={submitReport} />
    </View>
  );
}

export default function ConversationRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <ConversationScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  contextCard: { padding: 14, marginBottom: 8 },
  contextTitle: { ...textStyle("h4") },
  row: { alignItems: "center", gap: 10 },
  small: { ...textStyle("bodySmall"), marginTop: 4 },
  privacy: { ...textStyle("caption"), marginVertical: 8 },
  dayLine: { ...textStyle("caption"), textAlign: "center", marginVertical: 10 },
  eventRow: { alignSelf: "center", alignItems: "center", gap: 6, marginVertical: 6, paddingHorizontal: 12 },
  event: { ...textStyle("caption") },
  sender: { ...textStyle("caption"), marginBottom: 2, marginHorizontal: 6 },
  bubble: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth },
  msg: { ...textStyle("body") },
  location: { alignItems: "center", gap: 6 },
  meta: { gap: 6, alignSelf: "flex-end", marginTop: 4 },
  metaText: { ...textStyle("caption") },
  composer: { alignItems: "flex-end", padding: 8, gap: 6, borderTopWidth: StyleSheet.hairlineWidth },
  iconBtn: { padding: 8 },
  input: { flex: 1, minHeight: 40, maxHeight: 120, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, ...textStyle("body") },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  closed: { padding: 14, borderTopWidth: StyleSheet.hairlineWidth },
});
