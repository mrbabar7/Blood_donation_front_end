import { openSettingsButtons } from "../../src/services/permissionService";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Image,
  Modal,
  ActivityIndicator,
  AppState,
  Keyboard,
} from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system/legacy";
import MapView, { Marker } from "react-native-maps";
import { useAppTheme } from "../../src/theme/ThemeContext";
import { typography, radii } from "../../src/theme/tokens";
import { chatApi, ChatMessage } from "../../src/api/chat";
import { userApi } from "../../src/api/user";
import { seekerApi } from "../../src/api/seeker";
import { useRole } from "../../src/context/RoleContext";
import { SmallButton } from "../../src/components/DesignKit";
import { apiError } from "../../src/api/client";
import { useAuth } from "../../src/context/AuthContext";
import { useSocket } from "../../src/context/SocketContext";
import { useFeatureFlag } from "../../src/context/FeatureFlagContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import { startVoiceCall } from "../../src/utils/callActions";
import { textStyle, textScale, inputScale, sansWeight } from "../../src/theme/typography";
import { LinearGradient } from "expo-linear-gradient";
import Icon from "../../src/components/Icon";
import UserAvatar from "../../src/components/UserAvatar";
import FallbackImage from "../../src/components/FallbackImage";
import { useNotificationActions } from "../../src/context/NotificationsContext";
import { registerActiveChat } from "../../src/utils/chatPresence";
import {
  CACHE_MESSAGE_LIMIT,
  MESSAGE_PAGE_SIZE,
  isLocalMessage,
  messageCursor,
  oldestPersisted,
  prependOlder,
  reconcileFirstPage,
} from "../../src/utils/chatPagination";
import { readChatCache, removeChatCache, writeChatCache } from "../../src/store/chatCache";
import ReportSheet from "../../src/components/chat/ReportSheet";
import DonationRequestCard from "../../src/components/chat/DonationRequestCard";
import { chatPhotoSource } from "../../src/chat/donationContext";
import { API_URL } from "../../src/config";
import { getAccessToken } from "../../src/services/sessionStorage";
import { donorSeekerReportApi } from "../../src/api/conversations";
import { useOrgText } from "../../src/i18n/organizationTranslations";

// ---- WhatsApp-style chat helpers ------------------------------------------

// Quick-reaction bar shown on long-press.
const REACTIONS = [
  "\u2764\uFE0F",
  "\u{1F44D}",
  "\u{1F62E}",
  "\u{1F622}",
  "\u{1F64F}",
];
// Same emoji with/without the variation selector (U+FE0F) must compare equal —
// matches the server's normalisation in chatController.js.
const normEmoji = (e?: string) => (e || "").replace(/\uFE0F/g, "");

const READ_TICK_COLOR = "#53C7FF";

type DateDivider = { divider: true; key: string; label: string };
// Small spinner row shown at the very top while an older page loads. It is a real list row
// (not ListHeaderComponent) so the sticky date-header indices stay aligned with listData.
type OlderLoader = { olderLoader: true; _id: string };
type ListItem = ChatMessage | DateDivider | OlderLoader;
const isDivider = (i: ListItem): i is DateDivider =>
  (i as DateDivider).divider === true;
const isOlderLoader = (i: ListItem): i is OlderLoader =>
  (i as OlderLoader).olderLoader === true;

// "10:45 AM"
const formatTime = (iso: string) => {
  const d = new Date(iso);
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m} ${suffix}`;
};

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

// "Today" / "Yesterday" / "DD/MM/YYYY"
const formatDayLabel = (iso: string, t: (k: any) => string) => {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
  );
  if (dayKey(iso) === dayKey(now.toISOString())) return t("chatToday");
  if (dayKey(iso) === dayKey(yesterday.toISOString()))
    return t("chatYesterday");
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
};

type MessageStatus = "sent" | "delivered" | "read";
const messageStatus = (m: ChatMessage): MessageStatus =>
  m.isRead ? "read" : m.deliveredAt ? "delivered" : "sent";

// Single grey check = sent, double grey = delivered, double blue = read.
const StatusTicks = ({ status }: { status: MessageStatus }) => (
  <Icon
    name={status === "sent" ? "checkmark" : "checkmark-done"}
    size={15}
    color={status === "read" ? READ_TICK_COLOR : "rgba(255,255,255,0.8)"}
    style={{ marginLeft: 4 }}
  />
);

// Outgoing-message status glyph. Local-only messages show a clock while
// sending / an alert when failed; once the server confirms, the existing
// sent / delivered / read ticks take over.
const OutgoingStatus = ({ message }: { message: ChatMessage }) => {
  if (message.localStatus === "sending") {
    return (
      <Icon
        name="time-outline"
        size={14}
        color="rgba(255,255,255,0.8)"
        style={{ marginLeft: 4 }}
      />
    );
  }
  if (message.localStatus === "failed") {
    return (
      <Icon
        name="alert-circle"
        size={15}
        color="#FFD2CC"
        style={{ marginLeft: 4 }}
      />
    );
  }
  return <StatusTicks status={messageStatus(message)} />;
};

const makeLocalId = () =>
  `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const isLocalId = (id?: string) => !!id && id.startsWith("local-");

// Typing indicator tuning.
const TYPING_EMIT_INTERVAL_MS = 2500; // at most one "typing" emit per window
const TYPING_IDLE_STOP_MS = 2000; // stop-typing after this much inactivity
// Must comfortably exceed TYPING_EMIT_INTERVAL_MS (the peer refreshes every 2.5 s) so a slow
// network or one late packet does not make the indicator flicker off between refreshes.
const PEER_TYPING_TIMEOUT_MS = 6000; // clear peer's "typing…" if no stop arrives
// Incoming messages that arrive within this window are acknowledged as read in ONE socket
// event (the server already accepts an id list), instead of one DB round trip per message.
const READ_RECEIPT_BATCH_MS = 300;

type PendingSend = {
  requestId: string;
  payload: Parameters<typeof chatApi.sendMessage>[1];
};

const groupReactions = (reactions: { userId: string; emoji: string }[]) => {
  const map = new Map<string, number>();
  reactions.forEach((r) => {
    const key = normEmoji(r.emoji);
    map.set(key, (map.get(key) || 0) + 1);
  });
  return Array.from(map.entries()).map(([emoji, count]) => ({ emoji, count }));
};

export default function Chat() {
  const { theme } = useAppTheme();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { user } = useAuth();
  const socket = useSocket();
  const callingEnabled = useFeatureFlag("voice_calling");
  const { requestId, peerName, peerPhoto } = useLocalSearchParams<{
    requestId: string;
    peerName?: string;
    peerPhoto?: string;
  }>();
  const { markReadByRequest } = useNotificationActions();
  // Opening the conversation for a request counts as viewing it: clear its
  // unread notifications (idempotent; skipped when nothing is unread).
  useEffect(() => {
    if (requestId) markReadByRequest(String(requestId));
  }, [requestId, markReadByRequest]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const ownerId = user?.userId ? String(user.userId) : null;
  // Older-message paging. Refs (not state) so scroll events always see the latest values.
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadingOlderRef = useRef(false);
  const hasOlderRef = useRef(false);
  // Paging is armed only after the first scroll-to-bottom, so the list sitting at offset 0
  // while it mounts does not read as "scrolled to the top".
  const olderEnabledRef = useRef(false);
  // True once the newest page has been confirmed by the server (never cache before that).
  const syncedRef = useRef(false);
  // Ids that came from the cache and are not yet confirmed by the server.
  const cachedIdsRef = useRef<Set<string>>(new Set());
  // Bumped whenever a different conversation is opened: late responses of the previous one are dropped.
  const openTokenRef = useRef(0);
  const contentHeightRef = useRef(0);
  const layoutHeightRef = useRef(0);
  const [otherUserId, setOtherUserId] = useState<string | null>(null);
  // Header values handed over by the Chats list paint the header before any network call.
  const [otherName, setOtherName] = useState<string | null>(
    typeof peerName === "string" && peerName ? peerName : null,
  );
  // The OTHER participant's photo (never the signed-in user's own).
  const [otherPhoto, setOtherPhoto] = useState<string>(
    typeof peerPhoto === "string" ? peerPhoto : "",
  );
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  // Photo being viewed full-screen (tap any image bubble), null when closed.
  const [viewerImage, setViewerImage] = useState<string | null>(null);
  const [savingImage, setSavingImage] = useState(false);
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  // Optimistic sending: payloads for messages that only exist locally so far
  // (kept for retry), and status events that raced ahead of their API reply.
  const pendingRef = useRef<Map<string, PendingSend>>(new Map());
  const earlyStatusRef = useRef<Map<string, Partial<ChatMessage>>>(new Map());
  const messagesRef = useRef<ChatMessage[]>([]);
  // Typing indicator plumbing (refs so timers/cleanup never see stale values).
  const typingActiveRef = useRef(false);
  const lastTypingEmitRef = useRef(0);
  const stopTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peerTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const otherUserIdRef = useRef<string | null>(null);
  const activeRequestIdRef = useRef<string>(requestId);
  const socketRef = useRef<typeof socket>(socket);
  const [chatDeletedInfo, setChatDeletedInfo] = useState<{
    reason: string;
    at: string;
  } | null>(null);
  const listRef = useRef<FlatList>(null);
  // Prevent onContentSizeChange from repeatedly calling scrollToEnd while
  // images/maps and other native children finish mounting.
  const didInitialScrollRef = useRef(false);
  // Message being replied to (quoted preview above the composer) and the
  // message whose long-press menu (reaction bar + Reply/Delete) is open.
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [menuMessage, setMenuMessage] = useState<ChatMessage | null>(null);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  // Private photos load with the signed-in person's token.
  const [photoToken, setPhotoToken] = useState<string | null>(null);
  useEffect(() => {
    getAccessToken().then(setPhotoToken).catch(() => {});
  }, []);
  const photo = (url: string) => chatPhotoSource(url, String(API_URL || ""), photoToken);
  const { t: orgT } = useOrgText();

  const [liveSharing, setLiveSharing] = useState<{
    messageId: string;
    expiresAt: number;
  } | null>(null);
  const liveShareRef = useRef<{
    messageId: string;
    watchSub: Location.LocationSubscription | null;
    expireTimer: ReturnType<typeof setTimeout> | null;
  } | null>(null);
  const [requestIds, setRequestIds] = useState<string[]>([requestId]);
  const [activeRequestId, setActiveRequestId] = useState<string>(requestId);
  // Final lifecycle statuses make the conversation read-only (Request
  // Lifecycle baseline §5.3): history stays visible, the composer and the
  // call button are hidden. Set by the server (`readOnly`, or CHAT_READ_ONLY
  // on a refused send).
  const [readOnly, setReadOnly] = useState(false);
  const markReadOnlyIf = (err: any) => {
    if (err?.response?.data?.code === "CHAT_READ_ONLY") {
      setReadOnly(true);
      return true;
    }
    return false;
  };
  const requestIdsRef = useRef<string[]>([requestId]);
  useEffect(() => {
    requestIdsRef.current = requestIds;
  }, [requestIds]);
  messagesRef.current = messages;
  socketRef.current = socket;
  useEffect(() => {
    otherUserIdRef.current = otherUserId;
  }, [otherUserId]);
  useEffect(() => {
    activeRequestIdRef.current = activeRequestId;
  }, [activeRequestId]);

  // New design: pinned "Donor has started his donation, do you agree?" banner (seeker only).
  // Uses the same Agree / Not yet requests as the Requests tab. The status is read from the
  // seeker's own request list, so nothing changes for donors or for any other chat.
  const { role: appRole } = useRole();
  const [lcStatus, setLcStatus] = useState<string | null>(null);
  const [lcBusy, setLcBusy] = useState<"agree" | "notYet" | null>(null);
  const refreshLifecycle = useCallback(async () => {
    if (appRole !== "seeker" || !activeRequestIdRef.current) return;
    try {
      const res = await seekerApi.myRequestsPage({ tab: "active", limit: 50 });
      const rows: any[] = res.data?.requests ?? [];
      const mine = rows.find((r) => String(r._id) === String(activeRequestIdRef.current));
      setLcStatus(mine ? String(mine.status) : null);
    } catch {
      /* the banner is optional: a failed lookup just leaves it hidden */
    }
  }, [appRole]);
  useEffect(() => {
    void refreshLifecycle();
  }, [refreshLifecycle, activeRequestId, messages.length]);
  const answerDonation = async (kind: "agree" | "notYet") => {
    if (lcBusy) return;
    setLcBusy(kind);
    try {
      const res =
        kind === "agree"
          ? await seekerApi.agreeToDonation(String(activeRequestId))
          : await seekerApi.disagreeToDonation(String(activeRequestId));
      setLcStatus(String((res as any)?.data?.status ?? (kind === "agree" ? "agreed" : "seeker_not_yet")));
      alert(t(kind === "agree" ? "lcAgree" : "lcNotYet"), t(kind === "agree" ? "lcAgreedToast" : "lcNotYetToast"));
    } catch (err) {
      alert(t(kind === "agree" ? "lcAgree" : "lcNotYet"), apiError(err).message);
      void refreshLifecycle();
    } finally {
      setLcBusy(null);
    }
  };

  // This conversation is "on screen" only while the screen is FOCUSED (not
  // merely mounted underneath another screen). The foreground message banner,
  // the Chats list and the foreground push handler all consult this through
  // utils/chatPresence.ts to decide whether an incoming message belongs to the
  // thread the user is looking at. The thread merges every request shared with
  // this person, so a message matches on ANY of this screen's request ids or on
  // the other participant's user id (both read from refs: they load async).
  useFocusEffect(
    useCallback(() => {
      return registerActiveChat(({ requestId: rid, otherUserId: uid }) => {
        if (
          rid &&
          (String(rid) === String(requestId) ||
            requestIdsRef.current.includes(String(rid)))
        )
          return true;
        return (
          !!uid &&
          !!otherUserIdRef.current &&
          String(uid) === String(otherUserIdRef.current)
        );
      });
    }, [requestId]),
  );

  // Keyboard: ONE boolean, "is the keyboard up", drives both halves of the
  // bottom spacing so they can never disagree (see the KeyboardAvoidingView and
  // the composer's paddingBottom below). Also keeps the newest message in view
  // when the keyboard opens.
  //  - iOS reports will-show/will-hide, i.e. at the start of the animation.
  //  - Android only reports did-show/did-hide (after the animation).
  useEffect(() => {
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvt, () => {
      setKeyboardVisible(true);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    });
    const hideSub = Keyboard.addListener(hideEvt, () =>
      setKeyboardVisible(false),
    );
    // Coming back from the background, the keyboard may have been closed by
    // the system without this screen hearing about it; resync so the composer
    // can't stay stuck in its "keyboard open" layout.
    const appSub = AppState.addEventListener("change", (state) => {
      if (state === "active") setKeyboardVisible(Keyboard.isVisible());
    });
    return () => {
      showSub.remove();
      hideSub.remove();
      appSub.remove();
    };
  }, []);

  // Older page (pull toward the top). Guarded against double requests, a conversation switch
  // mid-flight and duplicate rows; the scroll position is held by maintainVisibleContentPosition.
  const loadOlder = useCallback(async () => {
    if (
      !olderEnabledRef.current ||
      !syncedRef.current ||
      loadingOlderRef.current ||
      !hasOlderRef.current
    )
      return;
    const peer = otherUserIdRef.current;
    const anchor = oldestPersisted(messagesRef.current);
    if (!peer || !anchor) return;
    const token = openTokenRef.current;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const res = await chatApi.getOlderMessages(peer, {
        limit: MESSAGE_PAGE_SIZE,
        before: messageCursor(anchor),
      });
      if (token !== openTokenRef.current) return;
      const older: ChatMessage[] = res.data.messages ?? [];
      hasOlderRef.current = !!res.data.pagination?.hasMore && older.length > 0;
      if (older.length > 0) setMessages((prev) => prependOlder(prev, older));
    } catch {
      // Leave hasOlder as is: scrolling to the top again retries.
    } finally {
      if (token === openTokenRef.current) {
        loadingOlderRef.current = false;
        setLoadingOlder(false);
      }
    }
  }, []);

  // Open: paint the cached thread at once (if any), then fetch ONLY the newest page and merge
  // it in. The header comes from the same single response.
  useEffect(() => {
    let cancelled = false;
    const token = ++openTokenRef.current;
    didInitialScrollRef.current = false;
    olderEnabledRef.current = false;
    syncedRef.current = false;
    cachedIdsRef.current = new Set();
    hasOlderRef.current = false;
    loadingOlderRef.current = false;
    setLoadingOlder(false);
    // Never show another conversation's messages while this one loads.
    setMessages([]);
    setLoading(true);
    let networkApplied = false;
    let cacheApplied = false;
    let cacheHasOlder = false;

    if (ownerId) {
      readChatCache(ownerId, String(requestId))
        .then((cached) => {
          if (cancelled || networkApplied || !cached) return;
          cacheApplied = true;
          cacheHasOlder = cached.hasOlder;
          cachedIdsRef.current = new Set(cached.messages.map((m: ChatMessage) => m._id));
          if (cached.peer.otherUserId) setOtherUserId(cached.peer.otherUserId);
          if (cached.peer.otherName) setOtherName(cached.peer.otherName);
          setOtherPhoto(cached.peer.otherPhoto || "");
          setRequestIds(cached.requestIds);
          setActiveRequestId(cached.activeRequestId);
          hasOlderRef.current = cached.hasOlder;
          setMessages(cached.messages);
          setLoading(false);
        })
        .catch(() => {});
    }

    chatApi
      .getThreadPage(requestId, { limit: MESSAGE_PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        networkApplied = true;
        const data = res.data;
        const resolvedOtherUserId = data.otherUserId ? String(data.otherUserId) : null;
        setOtherUserId(resolvedOtherUserId);
        if (data.otherName) setOtherName(data.otherName);
        if (typeof data.otherProfilePicture === "string")
          setOtherPhoto(data.otherProfilePicture);
        if (typeof data.otherIsOnline === "boolean") setPeerOnline(data.otherIsOnline);
        if (data.chatDeletedAt) {
          setChatDeletedInfo({
            reason: data.chatDeletedReason,
            at: data.chatDeletedAt,
          });
        }
        setRequestIds((data.requestIds ?? [requestId]).map(String));
        setActiveRequestId(String(data.activeRequestId ?? requestId));
        setReadOnly(data.readOnly === true);

        const serverMessages: ChatMessage[] = data.messages ?? [];
        const serverHasMore = !!data.pagination?.hasMore;
        setMessages((prev) => {
          const r = reconcileFirstPage(prev, serverMessages, {
            serverHasMore,
            cachedIds: cachedIdsRef.current,
            cacheHasOlder,
          });
          // Idempotent, so safe even if React re-runs this updater.
          hasOlderRef.current = r.hasOlder;
          return r.messages;
        });
        syncedRef.current = true;
        // Cache painted first and the sync appended newer messages: show them.
        if (cacheApplied)
          setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 80);
      })
      .catch((err) => {
        if (cancelled) return;
        const status = err?.response?.status;
        const gone = status === 403 || status === 404;
        // Cached messages stay visible through a flaky connection; only a real "this
        // conversation is unavailable" answer interrupts and forgets them.
        if (cacheApplied && !gone) {
          syncedRef.current = true;
          return;
        }
        if (gone && ownerId) {
          void removeChatCache(ownerId, [String(requestId)]);
          setMessages([]);
        }
        alert(t("chatUnavailable"), apiError(err).message);
      })
      .finally(() => {
        if (!cancelled && token === openTokenRef.current) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [requestId, ownerId]);

  // Persist the newest confirmed messages for the next open (writes are coalesced and
  // owner-scoped inside chatCache). Never before the server has confirmed the page, so a
  // stale cache is not re-stamped as fresh.
  useEffect(() => {
    if (!ownerId || !syncedRef.current || loading) return;
    const confirmed = messages.filter((m) => !isLocalMessage(m)).length;
    writeChatCache(ownerId, String(requestId), {
      messages,
      hasOlder: hasOlderRef.current || confirmed > CACHE_MESSAGE_LIMIT,
      peer: { otherUserId, otherName, otherPhoto },
      requestIds,
      activeRequestId,
    });
  }, [messages, loading, ownerId, requestId, otherUserId, otherName, otherPhoto, requestIds, activeRequestId]);

  useEffect(() => {
    if (!socket) return;
    const handler = (payload: { requestId: string; message: ChatMessage }) => {
      if (requestIdsRef.current.includes(payload.requestId)) {
        // Never double-insert a message we already have (socket + API race).
        setMessages((prev) =>
          prev.some((m) => m._id === payload.message._id)
            ? prev
            : [...prev, payload.message],
        );
        setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
        // A delivered message means the peer is no longer "typing" it.
        if (payload.message?.senderId === otherUserIdRef.current) {
          if (peerTypingTimerRef.current)
            clearTimeout(peerTypingTimerRef.current);
          setPeerTyping(false);
        }
      }
    };
    socket.on("chat_message", handler);
    return () => {
      socket.off("chat_message", handler);
    };
  }, [socket]);

  // The other person deleted one of their messages for everyone — swap it
  // for the tombstone in place, live, rather than waiting for a refetch.
  useEffect(() => {
    if (!socket) return;
    const handler = (payload: {
      requestId: string;
      messageId: string;
      removed?: boolean;
    }) => {
      if (!requestIdsRef.current.includes(payload.requestId)) return;
      setMessages((prev) =>
        payload.removed
          ? // Photo messages are erased outright on the server (document and
            // file) — remove the bubble instead of leaving a tombstone.
            prev.filter((m) => m._id !== payload.messageId)
          : prev.map((m) =>
              m._id === payload.messageId
                ? {
                    ...m,
                    deletedForEveryone: true,
                    text: "",
                    image: undefined,
                    location: undefined,
                  }
                : m,
            ),
      );
    };
    socket.on("chat_message_deleted", handler);
    return () => {
      socket.off("chat_message_deleted", handler);
    };
  }, [socket]);
  useEffect(() => {
    if (!socket) return;
    const handler = (payload: { requestId: string; reason: string }) => {
      if (!requestIdsRef.current.includes(payload.requestId)) return;
      setMessages([]);
      setChatDeletedInfo({
        reason: payload.reason,
        at: new Date().toISOString(),
      });
    };
    socket.on("chat_history_deleted", handler);
    return () => {
      socket.off("chat_history_deleted", handler);
    };
  }, [socket]);
  useEffect(() => {
    if (!socket) return;
    const handler = (payload: { requestId: string }) => {
      if (!requestIdsRef.current.includes(payload.requestId)) return;
      alert(t("donorMarkedDonatedTitle"), t("donorMarkedDonatedBody"));
    };
    socket.on("donor_marked_donated", handler);
    return () => {
      socket.off("donor_marked_donated", handler);
    };
  }, [socket]);
  useEffect(() => {
    if (!socket) return;
    const handler = (payload: {
      requestId: string;
      messageId: string;
      latitude: number;
      longitude: number;
      isLive: boolean;
      expiresAt?: string;
    }) => {
      if (!requestIdsRef.current.includes(payload.requestId)) return;
      setMessages((prev) =>
        prev.map((m) =>
          m._id === payload.messageId && m.location
            ? {
                ...m,
                location: {
                  ...m.location,
                  latitude: payload.latitude,
                  longitude: payload.longitude,
                  isLive: payload.isLive,
                  expiresAt: payload.expiresAt ?? m.location.expiresAt,
                },
              }
            : m,
        ),
      );
    };
    socket.on("chat_location_update", handler);
    return () => {
      socket.off("chat_location_update", handler);
    };
  }, [socket]);

  // Stop watching/pushing our own position if this screen goes away mid-share
  // (navigated back, or the thread unmounts for any other reason) — otherwise
  // watchPositionAsync would keep running against an unmounted screen.
  useEffect(() => {
    return () => {
      liveShareRef.current?.watchSub?.remove();
      if (liveShareRef.current?.expireTimer)
        clearTimeout(liveShareRef.current.expireTimer);
    };
  }, []);
  useEffect(() => {
    if (!socket || requestIds.length === 0) return;
    requestIds.forEach((id) => socket.emit("join_chat", id));
    const rejoin = () =>
      requestIds.forEach((id) => socket.emit("join_chat", id));
    socket.on("connect", rejoin);
    return () => {
      requestIds.forEach((id) => socket.emit("leave_chat", id));
      socket.off("connect", rejoin);
    };
  }, [socket, requestIds]);

  // ---- Read receipts (message_read -> messages_marked_read) ----
  // Tell the server when the user is actually looking at an incoming message,
  // so the sender's ticks turn blue. Only while the app is in the foreground.
  useEffect(() => {
    if (!socket) return;
    // requestId -> message ids waiting to be acknowledged (trailing batch).
    const pending = new Map<string, Set<string>>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      const foreground = AppState.currentState === "active";
      pending.forEach((ids, requestId) => {
        if (foreground && ids.size > 0 && socket.connected) {
          socket.emit("message_read", { requestId, messageIds: [...ids] });
        }
      });
      pending.clear();
    };
    const handler = (payload: { requestId: string; message: ChatMessage }) => {
      if (!requestIdsRef.current.includes(payload.requestId)) return;
      if (!payload.message || payload.message.senderId === user?.userId) return;
      if (AppState.currentState !== "active") return;
      let ids = pending.get(payload.requestId);
      if (!ids) pending.set(payload.requestId, (ids = new Set()));
      ids.add(payload.message._id);
      if (!timer) timer = setTimeout(flush, READ_RECEIPT_BATCH_MS);
    };
    socket.on("chat_message", handler);
    return () => {
      socket.off("chat_message", handler);
      if (timer) clearTimeout(timer);
      flush(); // don't lose a receipt that is still waiting when the screen closes
    };
  }, [socket, user?.userId]);

  // The other person read some of our messages -> blue double ticks, live.
  useEffect(() => {
    if (!socket) return;
    const handler = (payload: {
      requestId: string;
      messageIds?: string[];
      readAt?: string;
    }) => {
      if (!requestIdsRef.current.includes(payload.requestId)) return;
      const ids = new Set(payload.messageIds || []);
      ids.forEach((id) => {
        if (!messagesRef.current.some((m) => m._id === id))
          earlyStatusRef.current.set(id, {
            isRead: true,
            readAt: payload.readAt,
            deliveredAt: payload.readAt,
          });
      });
      setMessages((prev) =>
        prev.map((m) =>
          ids.has(m._id)
            ? {
                ...m,
                isRead: true,
                readAt: payload.readAt,
                deliveredAt: m.deliveredAt ?? payload.readAt,
              }
            : m,
        ),
      );
    };
    socket.on("messages_marked_read", handler);
    return () => {
      socket.off("messages_marked_read", handler);
    };
  }, [socket]);

  // The other person's app connected -> grey double ticks, live.
  useEffect(() => {
    if (!socket) return;
    const handler = (payload: {
      requestId: string;
      messageIds?: string[];
      deliveredAt?: string;
    }) => {
      if (!requestIdsRef.current.includes(payload.requestId)) return;
      const ids = new Set(payload.messageIds || []);
      ids.forEach((id) => {
        if (!messagesRef.current.some((m) => m._id === id))
          earlyStatusRef.current.set(id, { deliveredAt: payload.deliveredAt });
      });
      setMessages((prev) =>
        prev.map((m) =>
          ids.has(m._id) && !m.deliveredAt
            ? { ...m, deliveredAt: payload.deliveredAt }
            : m,
        ),
      );
    };
    socket.on("message_delivered", handler);
    return () => {
      socket.off("message_delivered", handler);
    };
  }, [socket]);

  // Reactions changed on a message (by either person).
  useEffect(() => {
    if (!socket) return;
    const handler = (payload: {
      requestId: string;
      messageId: string;
      reactions: { userId: string; emoji: string }[];
    }) => {
      if (!requestIdsRef.current.includes(payload.requestId)) return;
      setMessages((prev) =>
        prev.map((m) =>
          m._id === payload.messageId
            ? { ...m, reactions: payload.reactions }
            : m,
        ),
      );
    };
    socket.on("message_reaction", handler);
    return () => {
      socket.off("message_reaction", handler);
    };
  }, [socket]);

  // ---- Typing indicator (peer -> me) ----
  // The server relays `user_typing` to my personal room. Shown in the header
  // instead of online/offline; auto-clears if the stop event never arrives.
  useEffect(() => {
    if (!socket) return;
    const handler = (payload: { fromUserId?: string; isTyping?: boolean }) => {
      if (
        !payload?.fromUserId ||
        String(payload.fromUserId) !== otherUserIdRef.current
      )
        return;
      if (peerTypingTimerRef.current) clearTimeout(peerTypingTimerRef.current);
      if (payload.isTyping) {
        setPeerTyping(true);
        peerTypingTimerRef.current = setTimeout(
          () => setPeerTyping(false),
          PEER_TYPING_TIMEOUT_MS,
        );
      } else {
        setPeerTyping(false);
      }
    };
    socket.on("user_typing", handler);
    return () => {
      socket.off("user_typing", handler);
      if (peerTypingTimerRef.current) clearTimeout(peerTypingTimerRef.current);
    };
  }, [socket]);

  // Peer presence, live (the server broadcasts donor_status_changed on every
  // connect/disconnect).
  useEffect(() => {
    if (!socket) return;
    const handler = (payload: { userId?: string; isOnline?: boolean }) => {
      if (
        payload?.userId &&
        String(payload.userId) === otherUserIdRef.current &&
        typeof payload.isOnline === "boolean"
      ) {
        setPeerOnline(payload.isOnline);
        if (!payload.isOnline) setPeerTyping(false);
      }
    };
    socket.on("donor_status_changed", handler);
    return () => {
      socket.off("donor_status_changed", handler);
    };
  }, [socket]);

  // ---- Typing indicator (me -> peer) ----
  const emitTypingEvent = (isTyping: boolean) => {
    const to = otherUserIdRef.current;
    const sock = socketRef.current;
    if (!sock || !to) return;
    sock.emit(isTyping ? "typing" : "stop_typing", {
      toUserId: to,
      requestId: activeRequestIdRef.current,
    });
  };
  const stopTyping = () => {
    if (stopTypingTimerRef.current) {
      clearTimeout(stopTypingTimerRef.current);
      stopTypingTimerRef.current = null;
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      emitTypingEvent(false);
    }
  };
  const handleChangeText = (value: string) => {
    setText(value);
    if (!value.trim()) {
      stopTyping();
      return;
    }
    const now = Date.now();
    // Debounced emit: first keystroke, then at most once per interval, so the
    // socket is never flooded while the user keeps typing.
    if (
      !typingActiveRef.current ||
      now - lastTypingEmitRef.current > TYPING_EMIT_INTERVAL_MS
    ) {
      typingActiveRef.current = true;
      lastTypingEmitRef.current = now;
      emitTypingEvent(true);
    }
    if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
    stopTypingTimerRef.current = setTimeout(stopTyping, TYPING_IDLE_STOP_MS);
  };
  // Leaving the screen (or backgrounding the app) must never leave the peer
  // staring at a stuck "typing…".
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") stopTyping();
    });
    return () => {
      sub.remove();
      stopTyping();
    };
  }, []);

  // While the app is backgrounded we must NOT count as "in the chat room", or
  // the server would suppress the push notification (see isUserInChatRoom in
  // chatController.sendMessage). Leave on background; on return, re-join and
  // mark whatever arrived meanwhile as read.
  useEffect(() => {
    if (!socket) return;
    const sub = AppState.addEventListener("change", (state) => {
      const ids = requestIdsRef.current;
      if (state === "background") {
        ids.forEach((id) => socket.emit("leave_chat", id));
      } else if (state === "active") {
        ids.forEach((id) => socket.emit("join_chat", id));
        socket.emit("message_read", { requestIds: ids });
      }
    });
    return () => sub.remove();
  }, [socket]);

  const scrollToEndSoon = () =>
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);

  // Builds the local placeholder shown immediately while the API call runs.
  const buildLocalMessage = (
    extra: Partial<ChatMessage>,
    replyTarget: ChatMessage | null,
  ): ChatMessage => ({
    _id: makeLocalId(),
    requestId: activeRequestId,
    senderId: String(user?.userId ?? ""),
    receiverId: otherUserId ?? "",
    createdAt: new Date().toISOString(),
    localStatus: "sending",
    ...(replyTarget
      ? {
          replyToMessageId: replyTarget._id,
          replyPreview: {
            messageId: replyTarget._id,
            senderId: replyTarget.senderId,
            text: replyTarget.text,
            type: replyTarget.image?.url
              ? ("image" as const)
              : replyTarget.location && !replyTarget.text?.trim()
                ? ("location" as const)
                : ("text" as const),
            deleted: false,
          },
        }
      : {}),
    ...extra,
  });

  // Sends (or re-sends) a local message and reconciles it with the server's
  // copy: the placeholder is swapped in place for the real message, so the
  // list never shows a duplicate, and the existing tick logic takes over.
  const deliver = async (localId: string) => {
    const pending = pendingRef.current.get(localId);
    if (!pending) return;
    setMessages((prev) =>
      prev.map((m) =>
        m._id === localId ? { ...m, localStatus: "sending" } : m,
      ),
    );
    try {
      const res = await chatApi.sendMessage(pending.requestId, pending.payload);
      const serverMsg: ChatMessage = res.data.message;
      pendingRef.current.delete(localId);
      const early = earlyStatusRef.current.get(serverMsg._id);
      earlyStatusRef.current.delete(serverMsg._id);
      const finalMsg: ChatMessage = early
        ? { ...serverMsg, ...early }
        : serverMsg;
      setMessages((prev) => {
        const idx = prev.findIndex((m) => m._id === localId);
        const alreadyHave = prev.some((m) => m._id === finalMsg._id);
        if (idx === -1) return alreadyHave ? prev : [...prev, finalMsg];
        const next = [...prev];
        if (alreadyHave) {
          next.splice(idx, 1); // server copy already present — drop placeholder
        } else {
          next[idx] = finalMsg; // swap in place, keeps position
        }
        return next;
      });
      scrollToEndSoon();
    } catch (err: any) {
      markReadOnlyIf(err);
      // Keep the message visible and retryable instead of removing it.
      setMessages((prev) =>
        prev.map((m) =>
          m._id === localId ? { ...m, localStatus: "failed" } : m,
        ),
      );
    }
  };

  const retrySend = (localId: string) => {
    if (!pendingRef.current.has(localId)) return;
    deliver(localId);
  };

  const discardLocal = (localId: string) => {
    pendingRef.current.delete(localId);
    setMessages((prev) => prev.filter((m) => m._id !== localId));
  };

  const send = () => {
    const draft = text.trim();
    if (!draft) return;
    const replyTarget = replyingTo;
    setText("");
    setReplyingTo(null);
    stopTyping();
    const local = buildLocalMessage({ text: draft }, replyTarget);
    pendingRef.current.set(local._id, {
      requestId: activeRequestId,
      payload: { text: draft, replyToMessageId: replyTarget?._id },
    });
    setMessages((prev) => [...prev, local]);
    scrollToEndSoon();
    deliver(local._id);
  };

  // Photo messages. Picks (or shoots) an image, shows it in the thread
  // immediately in an "uploading" state, then hands it to the server as a
  // base64 data URI — the same transport register-organization.tsx already
  // uses for listing photos, validated server-side by utils/imageUpload.js.
  // `quality: 0.6` keeps a phone photo comfortably under the server's 5MB cap
  // without visibly degrading it.
  const pickAndSendImage = async (fromCamera: boolean) => {
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== "granted") {
        return alert(
          t("photoAccessTitle"),
          t("photoAccessBody"),
          perm.canAskAgain === false
            ? openSettingsButtons(t("cancel"), t("permOpenSettings"))
            : undefined,
        );
      }

      const opts: ImagePicker.ImagePickerOptions = {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.6,
        base64: true,
      };
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync(opts)
        : await ImagePicker.launchImageLibraryAsync(opts);

      const asset = result.assets?.[0];
      if (result.canceled || !asset?.base64) return;

      const mime = asset.mimeType || "image/jpeg";
      // Any caption already typed in the composer rides along with the photo
      // as one message, rather than arriving as a separate text bubble.
      const caption = text.trim();
      setText("");
      stopTyping();
      const replyTarget = replyingTo;
      setReplyingTo(null);

      const local = buildLocalMessage(
        {
          text: caption,
          // Local file URI renders instantly through the normal image bubble.
          image: { url: asset.uri, width: asset.width, height: asset.height },
        },
        replyTarget,
      );
      pendingRef.current.set(local._id, {
        requestId: activeRequestId,
        payload: {
          text: caption || undefined,
          replyToMessageId: replyTarget?._id,
          image: {
            dataUri: `data:${mime};base64,${asset.base64}`,
            width: asset.width,
            height: asset.height,
          },
        },
      });
      setMessages((prev) => [...prev, local]);
      scrollToEndSoon();
      deliver(local._id);
    } catch (err: any) {
      if (markReadOnlyIf(err)) return;
      alert(t("messageNotSent"), apiError(err).message);
    }
  };
  const saveImageToGallery = async (url: string) => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (perm.status !== "granted") {
        return alert(t("photoAccessTitle"), t("savePhotoPermissionBody"));
      }
      setSavingImage(true);
      const src = photo(url);
      const last = url.split("/").pop() || "";
      const filename = /\.(jpe?g|png|webp)$/i.test(last) ? last : `photo-${Date.now()}.jpg`;
      const target = `${FileSystem.cacheDirectory}${filename}`;
      const { uri } = await FileSystem.downloadAsync(src.uri, target, src.headers ? { headers: src.headers } : undefined);
      await MediaLibrary.saveToLibraryAsync(uri);
      alert(t("photoSavedTitle"), t("photoSavedBody"));
    } catch (err: any) {
      alert(t("couldntSavePhoto"), apiError(err).message);
    } finally {
      setSavingImage(false);
    }
  };

  // Long-press a bubble to delete it. "Delete for everyone" is only offered
  // on your own messages inside the server's ~1 hour window — offering it
  // otherwise would just produce a rejection from chatController.js.
  const confirmDeleteMessage = (msg: ChatMessage) => {
    if (msg.deletedForEveryone) return;
    const mine = msg.senderId === user?.userId;
    const withinWindow =
      Date.now() - new Date(msg.createdAt).getTime() < 60 * 60 * 1000;

    const buttons: any[] = [
      {
        text: t("deleteForMeLabel"),
        onPress: () => performDeleteMessage(msg, false),
      },
    ];
    if (mine && withinWindow) {
      buttons.push({
        text: t("deleteForEveryoneLabel"),
        style: "destructive",
        onPress: () => performDeleteMessage(msg, true),
      });
    }
    buttons.push({ text: t("cancelLabel"), style: "cancel" });

    alert(t("deleteMessageTitle"), t("deleteMessageBody"), buttons);
  };

  const performDeleteMessage = async (
    msg: ChatMessage,
    forEveryone: boolean,
  ) => {
    const removeOutright = !forEveryone || !!msg.image?.url;
    setMessages((prev) =>
      removeOutright
        ? prev.filter((m) => m._id !== msg._id)
        : prev.map((m) =>
            m._id === msg._id
              ? {
                  ...m,
                  deletedForEveryone: true,
                  text: "",
                  image: undefined,
                  location: undefined,
                }
              : m,
          ),
    );
    try {
      await chatApi.deleteMessage(
        msg.requestId || activeRequestId,
        msg._id,
        forEveryone,
      );
    } catch (err: any) {
      // Put it back — the optimistic update was wrong.
      setMessages((prev) => {
        const restored = prev.some((m) => m._id === msg._id)
          ? prev.map((m) => (m._id === msg._id ? msg : m))
          : [...prev, msg].sort(
              (a, b) =>
                new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime(),
            );
        return restored;
      });
      alert(t("couldntDeleteMessage"), apiError(err).message);
    }
  };

  // ---- Reply / long-press menu / reactions ----
  const senderLabel = (senderId?: string) =>
    senderId === user?.userId
      ? t("chatYouLabel")
      : otherName || t("chatWithYourMatch");

  // One-line description of a message, used in the composer quote box.
  const messageSnippet = (m: ChatMessage) => {
    if (m.image?.url)
      return `\u{1F4F7} ${m.text?.trim() || t("chatPhotoPreview")}`;
    if (m.text?.trim()) return m.text;
    if (m.location) return `\u{1F4CD} ${t("chatLocationPreview")}`;
    return "";
  };

  // Snippet for the quote rendered INSIDE a bubble (server-resolved).
  const quoteSnippet = (p: NonNullable<ChatMessage["replyPreview"]>) => {
    if (p.deleted) return t("chatMessageDeletedPreview");
    if (p.type === "image")
      return `\u{1F4F7} ${p.text?.trim() || t("chatPhotoPreview")}`;
    if (p.type === "location") return `\u{1F4CD} ${t("chatLocationPreview")}`;
    return p.text || "";
  };

  const startReply = (m: ChatMessage) => {
    if (m.deletedForEveryone || m.localStatus) return;
    setReplyingTo(m);
  };

  const openMessageMenu = (m: ChatMessage) => {
    if (m.deletedForEveryone) return;
    // Local-only messages have no server id yet — reactions/delete/reply would
    // hit the API with a placeholder id. Failed ones get retry / discard.
    if (m.localStatus === "sending") return;
    if (m.localStatus === "failed") {
      alert(t("chatFailedToSend"), undefined, [
        { text: t("chatRetryLabel"), onPress: () => retrySend(m._id) },
        {
          text: t("chatDeleteAction"),
          style: "destructive",
          onPress: () => discardLocal(m._id),
        },
        { text: t("cancelLabel"), style: "cancel" },
      ]);
      return;
    }
    setMenuMessage(m);
  };

  const reactTo = async (msg: ChatMessage, emoji: string) => {
    const me = user?.userId;
    if (!me) return;
    const prevReactions = msg.reactions ?? [];
    const existing = prevReactions.find((r) => r.userId === me);
    const others = prevReactions.filter((r) => r.userId !== me);
    // Same emoji again removes it; a different one replaces it (one per user).
    const next =
      existing && normEmoji(existing.emoji) === normEmoji(emoji)
        ? others
        : [...others, { userId: me, emoji }];

    setMessages((prev) =>
      prev.map((m) => (m._id === msg._id ? { ...m, reactions: next } : m)),
    );
    try {
      const res = await chatApi.reactToMessage(
        msg.requestId || activeRequestId,
        msg._id,
        emoji,
      );
      if (Array.isArray(res.data?.reactions)) {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === msg._id ? { ...m, reactions: res.data.reactions } : m,
          ),
        );
      }
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m._id === msg._id ? { ...m, reactions: prevReactions } : m,
        ),
      );
      alert(t("couldntReact"), apiError(err).message);
    }
  };

  // Day headers ("Today" / "Yesterday" / DD/MM/YYYY) interleaved with the
  // messages; their indices are what FlatList pins as sticky headers.
  const { listData, stickyIndices } = useMemo(() => {
    const out: ListItem[] = [];
    const indices: number[] = [];
    let lastKey = "";
    if (loadingOlder) out.push({ olderLoader: true, _id: "older-loader" });
    for (const m of messages) {
      const key = dayKey(m.createdAt);
      if (key !== lastKey) {
        lastKey = key;
        indices.push(out.length);
        out.push({
          divider: true,
          key: `day-${key}`,
          label: formatDayLabel(m.createdAt, t),
        });
      }
      out.push(m);
    }
    // Keep the sticky-index array aligned with the exact listData array.
    // Returning undefined when there are no headers also avoids asking the
    // native FlatList implementation to process an empty sticky-header list.
    return {
      listData: out,
      stickyIndices: indices.length > 0 ? indices : undefined,
    };
  }, [messages, t, loadingOlder]);

  const shareStaticLocation = async () => {
    const locPerm = await Location.requestForegroundPermissionsAsync();
    if (locPerm.status !== "granted")
      return alert(
        t("permissionNeededTitle"),
        t("locationAccessShareDesc"),
        locPerm.canAskAgain === false
          ? openSettingsButtons(t("cancel"), t("permOpenSettings"))
          : undefined,
      );
    const pos = await Location.getCurrentPositionAsync({});
    try {
      const res = await chatApi.sendMessage(activeRequestId, {
        location: {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          label: t("liveLocationLabel"),
        },
      });
      setMessages((prev) => [...prev, res.data.message]);
    } catch (err: any) {
      alert(t("couldntShareLocation"), apiError(err).message);
    }
  };
  const startLiveShare = async (durationMinutes: number) => {
    const locPerm = await Location.requestForegroundPermissionsAsync();
    if (locPerm.status !== "granted")
      return alert(
        t("permissionNeededTitle"),
        t("locationAccessShareDesc"),
        locPerm.canAskAgain === false
          ? openSettingsButtons(t("cancel"), t("permOpenSettings"))
          : undefined,
      );
    try {
      const pos = await Location.getCurrentPositionAsync({});
      const res = await chatApi.sendMessage(activeRequestId, {
        location: {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          label: t("liveLocationLabel"),
          isLive: true,
          durationMinutes,
        },
      });
      const message: ChatMessage = res.data.message;
      setMessages((prev) => [...prev, message]);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);

      const expiresAtMs = message.location?.expiresAt
        ? new Date(message.location.expiresAt).getTime()
        : Date.now() + durationMinutes * 60000;
      const watchSub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 8000,
          distanceInterval: 15,
        },
        (update) => {
          chatApi
            .updateLiveLocation(activeRequestId, message._id, {
              latitude: update.coords.latitude,
              longitude: update.coords.longitude,
            })
            .catch(() => {});
        },
      );
      const expireTimer = setTimeout(
        () => stopLiveShare(message._id),
        Math.max(expiresAtMs - Date.now(), 0),
      );
      liveShareRef.current = { messageId: message._id, watchSub, expireTimer };
      setLiveSharing({ messageId: message._id, expiresAt: expiresAtMs });
    } catch (err: any) {
      alert(t("couldntShareLocation"), apiError(err).message);
    }
  };

  const stopLiveShare = async (messageId: string) => {
    liveShareRef.current?.watchSub?.remove();
    if (liveShareRef.current?.expireTimer)
      clearTimeout(liveShareRef.current.expireTimer);
    liveShareRef.current = null;
    setLiveSharing(null);
    try {
      await chatApi.stopLiveLocation(activeRequestId, messageId);
    } catch {
      // Best-effort — expiresAt still lapses server-side even if this call fails.
    }
  };

  // The 📎 button: photos first (the common case), then location sharing.
  const openAttachmentMenu = () => {
    alert(t("attachTitle"), undefined, [
      { text: t("attachPhotoLibrary"), onPress: () => pickAndSendImage(false) },
      { text: t("attachCamera"), onPress: () => pickAndSendImage(true) },
      { text: t("attachLocation"), onPress: shareLocation },
      { text: t("cancelLabel"), style: "cancel" },
    ]);
  };

  const shareLocation = () => {
    alert(t("shareLocationTitle"), undefined, [
      { text: t("shareCurrentLocation"), onPress: shareStaticLocation },
      {
        text: t("shareLiveLocation"),
        onPress: () =>
          alert(t("liveLocationDurationTitle"), undefined, [
            { text: t("duration15Min"), onPress: () => startLiveShare(15) },
            { text: t("duration1Hour"), onPress: () => startLiveShare(60) },
            { text: t("duration8Hours"), onPress: () => startLiveShare(480) },
            { text: t("cancelLabel"), style: "cancel" },
          ]),
      },
      { text: t("cancelLabel"), style: "cancel" },
    ]);
  };

  const startCall = () => {
    if (!otherUserId) return;
    startVoiceCall(socket, router, {
      requestId: activeRequestId,
      toUserId: otherUserId,
      toUserName: otherName ?? undefined,
      fromName: user?.name,
    });
  };

  // Block the other person (Privacy & data > Blocked users). Hides both sides
  // from search/requests and stops messaging; leaves the screen when done.
  const confirmBlock = () => {
    if (!otherUserId) return;
    alert(t("blockUserTitle"), t("blockUserBody"), [
      {
        text: t("blockWord"),
        style: "destructive",
        onPress: async () => {
          try {
            await userApi.blockUser(otherUserId);
            router.back();
          } catch (err: any) {
            alert(t("errorTitle"), apiError(err).message);
          }
        },
      },
      { text: t("cancelLabel"), style: "cancel" },
    ]);
  };

  const confirmDeleteChat = () => {
    if (!otherUserId) return;
    alert(t("deleteChatTitle"), t("deleteChatMessage"), [
      { text: t("deleteForMeLabel"), onPress: () => performDeleteChat(false) },
      {
        text: t("deleteForEveryoneLabel"),
        style: "destructive",
        onPress: () => performDeleteChat(true),
      },
      { text: t("cancelLabel"), style: "cancel" },
    ]);
  };

  const performDeleteChat = async (forEveryone: boolean) => {
    if (!otherUserId) return;
    setDeleting(true);
    try {
      await chatApi.deleteConversation(otherUserId, forEveryone);
      // The deleted history must not flash from the cache if this conversation is reopened.
      if (ownerId)
        void removeChatCache(ownerId, [
          ...new Set([String(requestId), ...requestIdsRef.current.map(String)]),
        ]);
      router.back();
    } catch (err: any) {
      alert(t("couldntDeleteChat"), apiError(err).message);
    } finally {
      setDeleting(false);
    }
  };

  const presenceText = peerTyping
    ? t("chatTypingLabel")
    : peerOnline
      ? t("onlineNowLabel").replace(/^●\s*/, "")
      : t("offlineLabel");
  const presenceColor = peerTyping
    ? theme.primary
    : peerOnline
      ? theme.success
      : theme.textSecondary;
  const displayName = otherName || t("chatWithYourMatch");

  return (
    // Keyboard layout, in one place:
    //  - "padding" is the behaviour that is correct on iOS and on Android
    //    edge-to-edge (SDK 54), where the window no longer resizes by itself
    //    even though app.json sets softwareKeyboardLayoutMode "resize"
    //    (adjustResize). The custom header lives inside this view and the view
    //    starts at the top of the screen, so no vertical offset is needed.
    //  - On Android, KeyboardAvoidingView computes its padding from the
    //    keyboard event's coordinates, and after the keyboard hides it can keep
    //    a leftover (about one navigation-bar inset). The composer below ALSO
    //    adds the bottom safe-area inset, so that leftover showed up as a
    //    duplicated bottom gap. `enabled` gates it on the same keyboard flag as
    //    the composer: while the keyboard is closed it renders NO padding no
    //    matter what it computed earlier, so the composer returns to its exact
    //    safe-area resting position every time (back button, tap outside,
    //    scroll-dismiss). iOS reports exact frames, so it stays always enabled.
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.bg }}
      behavior="padding"
      keyboardVerticalOffset={0}
      enabled={Platform.OS === "ios" || keyboardVisible}
    >
      <View
        style={[
          styles.header,
          {
            borderColor: theme.border,
            backgroundColor: theme.bg,
            paddingTop: insets.top + 10,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityLabel={t("chatBackLabel")}
          style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, alignItems: "center", justifyContent: "center", marginRight: 10 }}
        >
          <Icon
            name={isRTL ? "arrow-forward" : "arrow-back"}
            size="medium"
            tone="primary"
          />
        </Pressable>
        <View style={styles.headerAvatarWrap}>
          <UserAvatar
            uri={otherPhoto}
            name={displayName}
            size={40}
            fontSize={18}
            backgroundColor={theme.secondary}
            textColor="#fff"
          />
          {peerOnline && (
            <View
              style={[
                styles.onlineDot,
                { backgroundColor: theme.success, borderColor: theme.bg },
              ]}
            />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0, marginLeft: 10 }}>
          <Text
            numberOfLines={1}
            style={[typography.bodyBold, { color: theme.textPrimary }]}
          >
            {displayName}
          </Text>
          {!loading && (
            <Text
              numberOfLines={1}
              style={{
                color: presenceColor,
                ...textScale("bodySmall"),
                marginTop: 1,
                fontFamily: peerTyping ? sansWeight("bold") : sansWeight("medium"),
                fontStyle: peerTyping ? "italic" : "normal",
              }}
            >
              {presenceText}
            </Text>
          )}
        </View>
        <Pressable
          onPress={startCall}
          hitSlop={10}
          accessibilityLabel={t("startVoiceCallAccessibilityLabel")}
          style={{ marginRight: 14, width: 38, height: 38, borderRadius: 13, overflow: "hidden", alignItems: "center", justifyContent: "center", display: callingEnabled && !readOnly ? "flex" : "none" }}
        >
          <LinearGradient pointerEvents="none" colors={["#30BEAB", "#1EA891"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <Icon name="call-outline" size="medium" color="#FFFFFF" />
        </Pressable>
        <Pressable
          onPress={confirmBlock}
          hitSlop={10}
          accessibilityLabel={t("blockWord")}
          style={{ marginRight: 14 }}
        >
          <Icon name="ban-outline" size="medium" tone="secondary" />
        </Pressable>
        <Pressable
          onPress={confirmDeleteChat}
          disabled={deleting}
          hitSlop={10}
          accessibilityLabel={t("deleteChatAccessibilityLabel")}
        >
          <Icon
            name="trash-outline"
            size="medium"
            tone="secondary"
          />
        </Pressable>
      </View>

      {!!activeRequestId && <DonationRequestCard requestId={String(activeRequestId)} refreshKey={messages.length} />}

      {appRole === "seeker" && lcStatus === "donation_started" && (
        <View
          style={{
            marginHorizontal: 12,
            marginBottom: 6,
            padding: 12,
            borderRadius: 16,
            borderWidth: 1,
            backgroundColor: theme.surface,
            borderColor: theme.border,
          }}
        >
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center" }}>
            <Icon name="lock-closed-outline" size="small" tone="active" />
            <Text
              style={[
                textStyle("bodySmall", "semibold"),
                { flex: 1, color: theme.textPrimary, textAlign: isRTL ? "right" : "left" },
                isRTL ? { marginRight: 8 } : { marginLeft: 8 },
              ]}
            >
              {t("lcSeekerStartedInfo")}
            </Text>
          </View>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", marginTop: 10 }}>
            <SmallButton label={t("lcAgree")} variant="primary" height={38} loading={lcBusy === "agree"} disabled={!!lcBusy} onPress={() => answerDonation("agree")} />
            <View style={{ width: 8 }} />
            <SmallButton label={t("lcNotYet")} variant="outline" ink height={38} loading={lcBusy === "notYet"} disabled={!!lcBusy} onPress={() => answerDonation("notYet")} />
          </View>
        </View>
      )}

      <FlatList
        ref={listRef}
        data={loading ? [] : listData}
        keyExtractor={(m) => (isDivider(m) ? m.key : String(m._id))}
        // Android's removeClippedSubviews implementation can get its native
        // child indexes out of sync when a FlatList contains dynamic sticky
        // headers. This screen inserts date-divider rows as sticky headers,
        // so keep clipping disabled to prevent the native
        // ViewGroup.addViewAt / ReactClippingViewManager crash.
        removeClippedSubviews={false}
        stickyHeaderIndices={loading ? undefined : stickyIndices}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingVertical: 12,
          flexGrow: 1,
        }}
        ListEmptyComponent={
          loading ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ActivityIndicator size="large" color={theme.primary} />
              <Text
                style={[
                  typography.bodyBold,
                  { color: theme.textSecondary, marginTop: 14 },
                ]}
              >
                {t("chatLoadingMessages")}
              </Text>
            </View>
          ) : chatDeletedInfo ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                paddingTop: 60,
                paddingHorizontal: 24,
              }}
            >
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  backgroundColor: theme.accent + "1A",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 14,
                }}
              >
                <Icon name="trash-outline" size="large" color={theme.accent} />
              </View>
              <Text
                style={[
                  typography.bodyBold,
                  {
                    color: theme.textPrimary,
                    marginBottom: 4,
                    textAlign: "center",
                  },
                ]}
              >
                {t("chatHistoryDeletedTitle")}
              </Text>
              <Text style={{ color: theme.textSecondary, textAlign: "center" }}>
                {chatDeletedInfo.reason === "completed"
                  ? t("chatHistoryDeletedCompletedDesc")
                  : t("chatHistoryDeletedTimeoutDesc")}
              </Text>
            </View>
          ) : (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                paddingTop: 60,
              }}
            >
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  backgroundColor: theme.surfaceAlt,
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 14,
                }}
              >
                <Icon
                  name="chatbubble-ellipses-outline"
                  size="large"
                  tone="secondary"
                />
              </View>
              <Text
                style={[
                  typography.bodyBold,
                  { color: theme.textPrimary, marginBottom: 4 },
                ]}
              >
                {t("noMessagesYetTitle")}
              </Text>
              <Text style={{ color: theme.textSecondary, textAlign: "center" }}>
                {t("noMessagesYetDesc")}
              </Text>
            </View>
          )
        }
        renderItem={({ item: rowItem }) => {
          if (isOlderLoader(rowItem)) {
            return (
              <View
                style={{ height: 36, alignItems: "center", justifyContent: "center" }}
                accessibilityLabel={t("chatLoadingOlderMessages")}
              >
                <ActivityIndicator size="small" color={theme.primary} />
              </View>
            );
          }
          if (isDivider(rowItem)) {
            return (
              <View style={styles.dayDividerRow}>
                <View
                  style={[
                    styles.dayDividerPill,
                    {
                      backgroundColor: theme.surfaceAlt,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.caption,
                      { color: theme.textSecondary, fontFamily: sansWeight("bold") },
                    ]}
                  >
                    {rowItem.label}
                  </Text>
                </View>
              </View>
            );
          }
          const item: ChatMessage = rowItem;
          const mine = item.senderId === user?.userId;
          const hasText = !!item.text && item.text.trim().length > 0;
          const hasLocationData =
            !!item.location &&
            item.location.latitude !== undefined &&
            item.location.latitude !== null &&
            item.location.longitude !== undefined &&
            item.location.longitude !== null;
          const isLocationMessage = !hasText && hasLocationData;

          // Convert and validate numerical coordinates safely
          const lat = Number(item.location?.latitude);
          const lng = Number(item.location?.longitude);
          const hasValidCoords =
            !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;

          const isActiveLive =
            !!item.location?.isLive &&
            (!item.location.expiresAt ||
              new Date(item.location.expiresAt).getTime() > Date.now());
          if (item.deletedForEveryone) {
            return (
              <View
                style={[
                  styles.bubble,
                  mine
                    ? {
                        alignSelf: "flex-end",
                        backgroundColor: theme.surfaceAlt,
                      }
                    : {
                        alignSelf: "flex-start",
                        backgroundColor: theme.surfaceAlt,
                      },
                  { flexDirection: "row", alignItems: "center", opacity: 0.8 },
                ]}
              >
                <Icon
                  name="ban-outline"
                  size={14}
                  tone="secondary"
                />
                <Text
                  style={{
                    color: theme.textSecondary,
                    fontStyle: "italic",
                    marginLeft: 6,
                    ...textScale("label"),
                  }}
                >
                  {t("messageDeletedLabel")}
                </Text>
              </View>
            );
          }

          const hasImage = !!item.image?.url;

          return (
            <ReanimatedSwipeable
              friction={2}
              leftThreshold={48}
              overshootLeft={false}
              renderLeftActions={() => (
                <View style={styles.swipeReplyIcon}>
                  <Icon
                    name="arrow-undo"
                    size="medium"
                    tone="secondary"
                  />
                </View>
              )}
              onSwipeableOpen={(_direction: any, swipeable: any) => {
                swipeable?.close?.();
                startReply(item);
              }}
            >
              <Pressable
                onPress={
                  item.localStatus === "failed"
                    ? () => retrySend(item._id)
                    : undefined
                }
                onLongPress={() => openMessageMenu(item)}
                delayLongPress={350}
                style={[
                  styles.bubble,
                  mine
                    ? {
                        alignSelf: "flex-end",
                        backgroundColor: theme.buttonBottom,
                        borderBottomRightRadius: 4,
                      }
                    : {
                        alignSelf: "flex-start",
                        backgroundColor: theme.surface,
                        borderWidth: 1,
                        borderColor: theme.border,
                        borderBottomLeftRadius: 4,
                      },
                  (isLocationMessage || hasImage) && styles.locationBubble,
                ]}
              >
                {!!item.replyToMessageId && !!item.replyPreview && (
                  <View
                    style={[
                      styles.quoteBox,
                      {
                        backgroundColor: mine
                          ? "rgba(255,255,255,0.18)"
                          : theme.surface,
                        borderLeftColor: mine ? "#fff" : theme.primary,
                      },
                      (isLocationMessage || hasImage) && { margin: 6 },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        typography.label,
                        { color: mine ? "#fff" : theme.primary },
                      ]}
                    >
                      {senderLabel(item.replyPreview.senderId)}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={{
                        color: mine
                          ? "rgba(255,255,255,0.85)"
                          : theme.textSecondary,
                        ...textScale("label"),
                        fontStyle: item.replyPreview.deleted
                          ? "italic"
                          : "normal",
                      }}
                    >
                      {quoteSnippet(item.replyPreview)}
                    </Text>
                  </View>
                )}
                {hasImage ? (
                  <View>
                    {/* The inner Pressable claims the touch, so it must forward
                      long-press itself or the bubble's delete menu never opens. */}
                    <Pressable
                      onPress={() => setViewerImage(item.image!.url)}
                      onLongPress={() => openMessageMenu(item)}
                      delayLongPress={350}
                    >
                      <FallbackImage
                        source={photo(item.image!.url)}
                        style={styles.chatImage}
                        resizeMode="cover"
                        fallbackStyle={{ alignItems: "center", justifyContent: "center", backgroundColor: "rgba(128,128,128,0.2)" }}
                        fallback={<Icon name="image-outline" size="medium" tone="secondary" />}
                      />
                    </Pressable>
                    {item.localStatus === "sending" && (
                      <View pointerEvents="none" style={styles.uploadOverlay}>
                        <ActivityIndicator size="small" color="#fff" />
                      </View>
                    )}
                    {hasText && (
                      <Text
                        style={{
                          color: mine ? "#fff" : theme.textPrimary,
                          paddingHorizontal: 10,
                          paddingTop: 8,
                          paddingBottom: 2,
                        }}
                      >
                        {item.text}
                      </Text>
                    )}
                  </View>
                ) : isLocationMessage ? (
                  <Pressable
                    onPress={() =>
                      hasValidCoords &&
                      router.push({
                        pathname: "/chat/shared-location",
                        params: {
                          latitude: String(lat),
                          longitude: String(lng),
                          label: item.location!.label || t("liveLocationLabel"),
                          messageId: item._id,
                          requestId: activeRequestId,
                          isLive: isActiveLive ? "1" : "0",
                          expiresAt: item.location!.expiresAt || "",
                          mine: mine ? "1" : "0",
                        },
                      })
                    }
                  >
                    <View>
                      {hasValidCoords ? (
                        <MapView
                          style={styles.locationPreview}
                          pointerEvents="none"
                          liteMode={Platform.OS === "android"}
                          initialRegion={{
                            latitude: lat,
                            longitude: lng,
                            latitudeDelta: 0.01,
                            longitudeDelta: 0.01,
                          }}
                        >
                          <Marker
                            coordinate={{
                              latitude: lat,
                              longitude: lng,
                            }}
                          />
                        </MapView>
                      ) : (
                        <View
                          style={[
                            styles.locationPreview,
                            {
                              justifyContent: "center",
                              alignItems: "center",
                              backgroundColor: theme.surface,
                            },
                          ]}
                        >
                          <Text style={{ color: theme.textSecondary }}>
                            {t("couldntShareLocation")}
                          </Text>
                        </View>
                      )}

                      {isActiveLive && (
                        <View
                          style={[
                            styles.liveBadge,
                            { backgroundColor: theme.accent },
                          ]}
                        >
                          <View style={styles.liveDot} />
                          <Text style={styles.liveBadgeText}>
                            {t("liveLabel")}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.locationCaption}>
                      <Icon name="location" size="medium" color={theme.accent} />
                      <Text
                        numberOfLines={1}
                        style={[
                          typography.label,
                          {
                            color: mine ? "#fff" : theme.textPrimary,
                            marginLeft: 6,
                            flexShrink: 1,
                          },
                        ]}
                      >
                        {item.location!.label || t("liveLocationLabel")}
                      </Text>
                    </View>

                    <Text
                      style={[
                        typography.caption,
                        {
                          color: mine
                            ? "rgba(255,255,255,0.85)"
                            : theme.textSecondary,
                          paddingHorizontal: 12,
                          paddingBottom: 10,
                        },
                      ]}
                    >
                      {isActiveLive
                        ? t("liveUpdatingCaption")
                        : t("tapToViewOnMap")}
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={{ color: mine ? "#fff" : theme.textPrimary }}>
                    {item.text}
                  </Text>
                )}
                {/* Exact time (10:45 AM) + status ticks on our own messages. */}
                <View
                  style={[
                    styles.metaRow,
                    (isLocationMessage || hasImage) && {
                      paddingHorizontal: 10,
                      paddingBottom: 6,
                    },
                  ]}
                >
                  <Text
                    style={{
                      ...textScale("bodySmall"),
                      color: mine
                        ? "rgba(255,255,255,0.8)"
                        : theme.textSecondary,
                    }}
                  >
                    {formatTime(item.createdAt)}
                  </Text>
                  {mine && <OutgoingStatus message={item} />}
                </View>
              </Pressable>
              {item.localStatus === "failed" && (
                <Pressable
                  onPress={() => retrySend(item._id)}
                  hitSlop={8}
                  accessibilityLabel={t("chatRetryLabel")}
                  style={styles.retryRow}
                >
                  <Icon name="refresh" size={14} color={theme.accent} />
                  <Text
                    style={{
                      color: theme.accent,
                      ...textStyle("bodySmall", "bold"),
                      marginLeft: 4,
                    }}
                  >
                    {t("chatFailedToSend")}
                  </Text>
                </Pressable>
              )}
              {!!item.reactions?.length && (
                <View
                  style={[
                    styles.reactionsRow,
                    {
                      alignSelf: mine ? "flex-end" : "flex-start",
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  {groupReactions(item.reactions).map((g) => (
                    <Text key={g.emoji} style={{ ...textScale("label") }}>
                      {g.emoji}
                      {g.count > 1 ? ` ${g.count}` : ""}
                    </Text>
                  ))}
                </View>
              )}
            </ReanimatedSwipeable>
          );
        }}
        // Keeps the message the user is reading in place when older pages are prepended.
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        scrollEventThrottle={64}
        onScroll={(e) => {
          if (e.nativeEvent.contentOffset.y < 400) void loadOlder();
        }}
        onLayout={(e) => {
          layoutHeightRef.current = e.nativeEvent.layout.height;
        }}
        onContentSizeChange={(_w, h) => {
          contentHeightRef.current = h;
          if (!loading && listData.length > 0 && !didInitialScrollRef.current) {
            didInitialScrollRef.current = true;
            requestAnimationFrame(() => {
              listRef.current?.scrollToEnd({ animated: false });
              // Arm older-page loading once the list has settled at the bottom.
              setTimeout(() => {
                olderEnabledRef.current = true;
                // Short messages that do not fill the screen produce no scroll events.
                if (contentHeightRef.current < layoutHeightRef.current) void loadOlder();
              }, 300);
            });
          }
        }}
      />

      {liveSharing && (
        <View style={[styles.liveBanner, { backgroundColor: theme.accent }]}>
          <View style={styles.liveDot} />
          <Text style={styles.liveBannerText}>
            {t("sharingLiveLocationBanner")}
          </Text>
          <Pressable onPress={() => stopLiveShare(liveSharing.messageId)}>
            <Text style={styles.liveBannerStop}>{t("stopSharingLabel")}</Text>
          </Pressable>
        </View>
      )}
      <Modal
        visible={!!viewerImage}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerImage(null)}
      >
        <View style={styles.viewerBackdrop}>
          <View style={styles.viewerBar}>
            <Pressable
              onPress={() => setViewerImage(null)}
              hitSlop={12}
              accessibilityLabel={t("closeLabel")}
            >
              <Icon name="close" size="large" tone="white" />
            </Pressable>
            <Pressable
              onPress={() => viewerImage && saveImageToGallery(viewerImage)}
              disabled={savingImage}
              hitSlop={12}
              accessibilityLabel={t("savePhotoLabel")}
            >
              {savingImage ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Icon name="download-outline" size="medium" tone="white" />
              )}
            </Pressable>
          </View>
          {viewerImage && (
            <FallbackImage
              source={photo(viewerImage)}
              style={styles.viewerImage}
              resizeMode="contain"
              fallbackStyle={{ alignItems: "center", justifyContent: "center" }}
              fallback={<Icon name="image-outline" size="medium" tone="white" />}
            />
          )}
        </View>
      </Modal>

      {/* Long-press menu: quick reaction bar + Reply / Delete. */}
      <Modal
        visible={!!menuMessage}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuMessage(null)}
      >
        <Pressable
          style={styles.menuBackdrop}
          onPress={() => setMenuMessage(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.menuCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.reactionBar}>
              {REACTIONS.map((emoji) => {
                const mineReaction = menuMessage?.reactions?.find(
                  (r) => r.userId === user?.userId,
                );
                const selected =
                  !!mineReaction &&
                  normEmoji(mineReaction.emoji) === normEmoji(emoji);
                return (
                  <Pressable
                    key={emoji}
                    onPress={() => {
                      const m = menuMessage;
                      setMenuMessage(null);
                      if (m) reactTo(m, emoji);
                    }}
                    style={[
                      styles.reactionBtn,
                      selected && { backgroundColor: theme.surfaceAlt },
                    ]}
                  >
                    <Text style={{ fontSize: 28 }}>{emoji}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              style={styles.menuRow}
              onPress={() => {
                const m = menuMessage;
                setMenuMessage(null);
                if (m) startReply(m);
              }}
            >
              <Icon
                name="arrow-undo-outline"
                size="medium"
                tone="primary"
              />
              <Text style={[styles.menuRowText, { color: theme.textPrimary }]}>
                {t("chatReplyAction")}
              </Text>
            </Pressable>
            <Pressable
              style={styles.menuRow}
              onPress={() => {
                const m = menuMessage;
                setMenuMessage(null);
                if (m) confirmDeleteMessage(m);
              }}
            >
              <Icon name="trash-outline" size="medium" color={theme.accent} />
              <Text style={[styles.menuRowText, { color: theme.accent }]}>
                {t("chatDeleteAction")}
              </Text>
            </Pressable>
            {!!menuMessage && menuMessage.senderId !== user?.userId && (
              <Pressable
                style={styles.menuRow}
                accessibilityRole="button"
                onPress={() => {
                  const m = menuMessage;
                  setMenuMessage(null);
                  if (m) setReporting(m);
                }}
              >
                <Icon name="flag-outline" size="medium" tone="secondary" />
                <Text style={[styles.menuRowText, { color: theme.textPrimary }]}>
                  {orgT("reportChatMessage")}
                </Text>
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <ReportSheet
        visible={!!reporting}
        title={orgT("convReportMessage")}
        onClose={() => setReporting(null)}
        onSubmit={async (reason, note) => {
          const m = reporting;
          if (!m) return;
          try {
            await donorSeekerReportApi.report(m.requestId || activeRequestId, m._id, { reason, note });
          } catch (err: any) {
            throw new Error(apiError(err).message);
          }
          setReporting(null);
          alert(orgT("convReportedTitle"), orgT("convReportedBody"));
        }}
      />

      {/* Quoted preview of the message being replied to. */}
      {replyingTo && (
        <View
          style={[
            styles.replyBar,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View
            style={[styles.replyAccent, { backgroundColor: theme.primary }]}
          />
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={[typography.label, { color: theme.primary }]}
            >
              {senderLabel(replyingTo.senderId)}
            </Text>
            <Text
              numberOfLines={2}
              style={{ color: theme.textSecondary, ...textScale("label") }}
            >
              {messageSnippet(replyingTo)}
            </Text>
          </View>
          <Pressable
            onPress={() => setReplyingTo(null)}
            hitSlop={10}
            accessibilityLabel={t("chatCancelReplyLabel")}
          >
            <Icon name="close" size="medium" tone="secondary" />
          </Pressable>
        </View>
      )}

      {readOnly ? (
        <View
          accessibilityRole="text"
          style={[
            styles.inputRow,
            {
              borderColor: theme.border,
              backgroundColor: theme.surface,
              paddingBottom: Math.max(insets.bottom, 12),
              paddingTop: 12,
              justifyContent: "center",
            },
          ]}
        >
          <Icon name="lock-closed-outline" size="small" tone="secondary" />
          <Text style={{ color: theme.textSecondary, marginLeft: 8, flexShrink: 1, ...textScale("label") }}>
            {t("chatReadOnlyNotice")}
          </Text>
        </View>
      ) : (
      <View
        style={[
          styles.inputRow,
          {
            borderColor: theme.border,
            backgroundColor: theme.bg,
            // The ONLY place the bottom safe-area inset is applied. Resting
            // (keyboard closed): clear the gesture bar / home indicator. Keyboard
            // open: the keyboard is the bottom edge, so just a small gap.
            paddingBottom: keyboardVisible ? 8 : Math.max(insets.bottom, 8),
          },
        ]}
      >
        <View
          style={[
            styles.composerField,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Pressable
            onPress={openAttachmentMenu}
            hitSlop={8}
            style={styles.attachBtn}
            accessibilityLabel={t("attachTitle")}
          >
            <Icon name="attach" size="medium" tone="secondary" />
          </Pressable>
          <TextInput
            value={text}
            onChangeText={handleChangeText}
            onBlur={stopTyping}
            placeholder={t("typeAMessage")}
            placeholderTextColor={theme.textSecondary}
            multiline
            style={[styles.input, { color: theme.textPrimary }]}
          />
        </View>
        <Pressable
          onPress={send}
          disabled={!text.trim()}
          accessibilityLabel={t("chatSendLabel")}
          style={[
            styles.sendBtn,
            {
              backgroundColor: theme.buttonBottom,
              opacity: text.trim() ? 1 : 0.5,
            },
          ]}
        >
          <Icon name="send" size="small" tone="white" />
        </Pressable>
      </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  headerAvatarWrap: { width: 40, height: 40 },
  headerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  onlineDot: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  uploadOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 220,
    height: 220,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  retryRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    marginTop: -4,
    marginBottom: 8,
    marginHorizontal: 4,
  },
  chatImage: {
    width: 220,
    height: 220,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  viewerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.94)",
    justifyContent: "center",
  },
  viewerBar: {
    position: "absolute",
    top: 54,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    zIndex: 2,
  },
  viewerImage: { width: "100%", height: "78%" },
  bubble: {
    maxWidth: "78%",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  locationBubble: { padding: 0, overflow: "hidden" },
  dayDividerRow: { alignItems: "center", paddingVertical: 6 },
  dayDividerPill: {
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 3,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 4,
  },
  quoteBox: {
    borderLeftWidth: 3,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 6,
  },
  reactionsRow: {
    flexDirection: "row",
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: -16,
    marginBottom: 8,
    marginHorizontal: 10,
  },
  swipeReplyIcon: {
    width: 56,
    justifyContent: "center",
    alignItems: "center",
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  menuCard: {
    borderRadius: radii.md,
    borderWidth: 1,
    paddingVertical: 8,
  },
  reactionBar: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingHorizontal: 8,
    paddingBottom: 8,
    marginBottom: 4,
  },
  reactionBtn: { padding: 6, borderRadius: radii.pill },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  menuRowText: { marginLeft: 12, ...textStyle("bodyLarge", "semibold") },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 12,
    marginTop: 8,
    padding: 8,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  replyAccent: {
    width: 3,
    alignSelf: "stretch",
    borderRadius: 2,
    marginRight: 8,
  },
  locationPreview: { width: 220, height: 140 },
  locationCaption: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 2,
  },
  liveBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#fff",
    marginRight: 5,
  },
  liveBadgeText: {
    color: "#fff",
    ...textStyle("bodySmall", "bold"),
  },
  liveBanner: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  liveBannerText: { color: "#fff", fontFamily: sansWeight("bold"), flex: 1, marginLeft: 8 },
  liveBannerStop: {
    color: "#fff",
    fontFamily: sansWeight("bold"),
    textDecorationLine: "underline",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  composerField: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 22,
    borderWidth: 1,
    marginRight: 8,
    minHeight: 44,
  },
  attachBtn: {
    width: 40,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    ...inputScale("bodyLarge"),
    paddingRight: 14,
    paddingTop: Platform.OS === "ios" ? 12 : 8,
    paddingBottom: Platform.OS === "ios" ? 12 : 8,
    textAlignVertical: "center",
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
