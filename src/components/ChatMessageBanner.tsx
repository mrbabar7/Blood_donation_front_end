import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Notifications from "expo-notifications";
import { useAppTheme } from "../theme/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { useLanguage } from "../context/LanguageContext";
import { chatApi, ChatMessage } from "../api/chat";
import { userApi, NotificationPrefs, QuietHours } from "../api/user";
import { bannerPreview } from "../utils/chatPreview";
import { isActiveChat, registerBannerChannel } from "../utils/chatPresence";
import { radii, typography } from "../theme/tokens";
import { textScale, textStyle, sansWeight } from "../theme/typography";
import Icon from "./Icon";
import UserAvatar from "./UserAvatar";

// ============================================================================
// Foreground chat banner.
//
// Mounted ONCE at the root (app/_layout.tsx), inside the socket / auth /
// language providers. When a chat message arrives while the app is open and the
// user is NOT looking at that conversation, a banner slides in from the top
// with the sender's avatar and name, a one-line preview, the time, and a close
// button. Tapping it opens exactly that conversation.
//
// Single source of truth: this listens to the SAME socket event the rest of the
// chat UI already uses ("chat_message", emitted by the backend to the
// recipient's user room for every message). It does not poll, does not read the
// OS notification, and the thread screen / Chats list keep their own handling.
// The conversation on screen is known through utils/chatPresence.ts, and the
// matching OS push is silenced for the same cases by
// services/foregroundNotifications.ts, so the user gets exactly one alert.
//
// BURST POLICY (several messages in quick succession)
//   * One banner on screen, ever — never stacked or overlapping.
//   * Messages are coalesced for COALESCE_MS, so a burst renders once.
//   * Same sender: the visible banner is UPDATED IN PLACE (latest preview and
//     time, plus a count badge) and its 4s timer restarts.
//   * Different sender: the LATEST message wins and replaces the banner; there
//     is deliberately no backlog — replaying 10 stale banners for 40 seconds
//     is worse than showing the newest one. The Chats list and tab-bar badge
//     still carry the full unread picture.
//
// SUPPRESSED when: the message is the user's own / a tombstone / a duplicate
// delivery; the app is not in the foreground; the conversation is on screen;
// "Chat messages" is switched off in Notification preferences or quiet hours
// are in effect (same rule the server uses to hold back chat pushes); or the OS
// notification permission is denied.
//
// The banner is silent and does no haptics on purpose: the OS already plays the
// channel sound for the fallback case, sound/vibration are subject to the
// device's silent/DND settings, and an ordinary message must not feel like a
// "success" event.
// ============================================================================

const BANNER_VISIBLE_MS = 4000; // auto-dismiss
const COALESCE_MS = 250; // collapse a burst into one render
const GATE_TTL_MS = 30_000; // how long notification prefs / OS permission are trusted
const DIRECTORY_MISS_RETRY_MS = 3000; // min gap between conversation-list lookups
const RESOLVE_TIMEOUT_MS = 1500; // never hold a banner longer than this for a name
const SEEN_LIMIT = 100;
const SLIDE_IN_MS = 260;
const SLIDE_OUT_MS = 200;

// Quiet hours are defined in Pakistan time on the server
// (utils/notificationPrefs.js, QUIET_HOURS_TZ_OFFSET, default +5). Mirrored so
// the banner honours the same window as the push.
const QUIET_TZ_OFFSET_HOURS = 5;

type ChatMessagePayload = {
  requestId?: string;
  message?: ChatMessage;
  // Added by the backend: the sender as THIS recipient sees them (same naming
  // the Chats list uses). Older servers omit it; the conversation list is the
  // fallback.
  sender?: { name?: string; profilePicture?: string };
};

type Person = { name: string; photo: string };

type BannerItem = {
  key: string; // conversation key = sender's user id
  requestId: string;
  senderId: string;
  name: string; // "" -> unknown, title falls back to a generic label
  photo: string;
  preview: string;
  at: string; // ISO time of the latest message in this banner
  count: number; // messages folded into this banner
};

type Gate = {
  at: number;
  prefs: NotificationPrefs | null;
  quiet: QuietHours | null;
  osDenied: boolean;
};

const inQuietHours = (q: QuietHours | null) => {
  if (!q || !q.enabled || q.startHour === q.endHour) return false;
  const h = (new Date().getUTCHours() + QUIET_TZ_OFFSET_HOURS + 24) % 24;
  return q.startHour < q.endHour ? h >= q.startHour && h < q.endHour : h >= q.startHour || h < q.endHour;
};

// Fail open: if preferences could not be fetched, the user is in the app and a
// banner is harmless; the server still decides what gets PUSHED.
const gateAllows = (g: Gate) => !g.osDenied && g.prefs?.chatMessages !== false && !inQuietHours(g.quiet);

// Same-conversation items fold into one (latest content, summed count);
// different conversations: the newer item simply replaces the older one.
const mergeItems = (base: BannerItem | null, next: BannerItem): BannerItem => {
  if (!base || base.key !== next.key) return next;
  const newer = new Date(next.at).getTime() >= new Date(base.at).getTime();
  const latest = newer ? next : base;
  return { ...latest, name: latest.name || base.name || next.name, photo: latest.photo || base.photo || next.photo, count: base.count + next.count };
};

// "10:45 AM" — same convention as the chat thread's bubbles.
const formatClock = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m} ${suffix}`;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export default function ChatMessageBannerHost() {
  const { theme } = useAppTheme();
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const socket = useSocket();

  const [current, setCurrent] = useState<BannerItem | null>(null);

  // Everything the socket listener / timers touch lives in refs so they are
  // registered once and never read a stale closure.
  const currentRef = useRef<BannerItem | null>(null);
  const shownRef = useRef(false); // true from slide-in start until hide() is called
  const pendingRef = useRef<BannerItem | null>(null);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenRef = useRef<Set<string>>(new Set());
  const gateRef = useRef<Gate | null>(null);
  const gateLoadRef = useRef<Promise<Gate> | null>(null);
  const directoryRef = useRef<{ at: number; byUser: Map<string, Person> }>({ at: 0, byUser: new Map() });
  const directoryLoadRef = useRef<Promise<void> | null>(null);
  const mountedRef = useRef(true);
  const userIdRef = useRef<string | null>(null);
  const tRef = useRef(t);
  const routerRef = useRef(router);
  const pathnameRef = useRef(pathname);
  const prevPathRef = useRef(pathname);
  userIdRef.current = user?.userId ? String(user.userId) : null;
  tRef.current = t;
  routerRef.current = router;
  pathnameRef.current = pathname;

  // 0 = off-screen, 1 = resting position.
  const slide = useRef(new Animated.Value(0)).current;
  const bump = useRef(new Animated.Value(1)).current;

  // ---- timers -------------------------------------------------------------
  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearHideTimer();
    if (!shownRef.current) return;
    shownRef.current = false;
    slide.stopAnimation();
    Animated.timing(slide, {
      toValue: 0,
      duration: SLIDE_OUT_MS,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      // `finished` is false when a new banner interrupted this slide-out.
      if (finished && !shownRef.current && mountedRef.current) {
        currentRef.current = null;
        setCurrent(null);
      }
    });
  }, [clearHideTimer, slide]);

  const startHideTimer = useCallback(() => {
    clearHideTimer();
    hideTimerRef.current = setTimeout(hide, BANNER_VISIBLE_MS);
  }, [clearHideTimer, hide]);

  // ---- presenting ---------------------------------------------------------
  const present = useCallback(
    (incoming: BannerItem) => {
      const visibleNow = shownRef.current ? currentRef.current : null;
      const merged = mergeItems(visibleNow, incoming);
      currentRef.current = merged;
      setCurrent(merged);

      if (!shownRef.current) {
        shownRef.current = true;
        slide.stopAnimation();
        Animated.timing(slide, {
          toValue: 1,
          duration: SLIDE_IN_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      } else {
        // Updated in place: a tiny pulse so the change is noticeable.
        bump.setValue(0.97);
        Animated.spring(bump, { toValue: 1, friction: 6, tension: 140, useNativeDriver: true }).start();
      }
      startHideTimer();

      const title = merged.name || tRef.current("chatBannerNewMessage");
      AccessibilityInfo.announceForAccessibility?.(`${title}. ${merged.preview}`);
    },
    [bump, slide, startHideTimer],
  );

  const flush = useCallback(() => {
    flushTimerRef.current = null;
    const item = pendingRef.current;
    pendingRef.current = null;
    if (item && mountedRef.current) present(item);
  }, [present]);

  const enqueue = useCallback(
    (item: BannerItem) => {
      pendingRef.current = mergeItems(pendingRef.current, item);
      if (!flushTimerRef.current) flushTimerRef.current = setTimeout(flush, COALESCE_MS);
    },
    [flush],
  );

  const dismissAll = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    pendingRef.current = null;
    hide();
  }, [hide]);

  // ---- gate: notification preferences + OS permission ----------------------
  const loadGate = useCallback((): Promise<Gate> => {
    const cached = gateRef.current;
    if (cached && Date.now() - cached.at < GATE_TTL_MS) return Promise.resolve(cached);
    if (!gateLoadRef.current) {
      gateLoadRef.current = (async () => {
        let prefs: NotificationPrefs | null = null;
        let quiet: QuietHours | null = null;
        let osDenied = false;
        try {
          const res = await userApi.getPreferences();
          prefs = res.data.notificationPrefs ?? null;
          quiet = res.data.quietHours ?? null;
        } catch {}
        try {
          const perm = await Notifications.getPermissionsAsync();
          osDenied = perm.status === "denied";
        } catch {}
        const gate: Gate = { at: Date.now(), prefs, quiet, osDenied };
        gateRef.current = gate;
        return gate;
      })().finally(() => {
        gateLoadRef.current = null;
      });
    }
    return gateLoadRef.current;
  }, []);

  // ---- who sent it (name + avatar) ----------------------------------------
  const refreshDirectory = useCallback((): Promise<void> => {
    if (!directoryLoadRef.current) {
      directoryLoadRef.current = (async () => {
        try {
          const res = await chatApi.getConversations();
          const rows: any[] = res.data.conversations ?? res.data ?? [];
          const byUser = new Map<string, Person>();
          rows.forEach((c) => {
            if (c?.otherUserId) byUser.set(String(c.otherUserId), { name: c.otherName || "", photo: c.otherProfilePicture || "" });
          });
          directoryRef.current = { at: Date.now(), byUser };
        } catch {
          directoryRef.current = { ...directoryRef.current, at: Date.now() };
        }
      })().finally(() => {
        directoryLoadRef.current = null;
      });
    }
    return directoryLoadRef.current;
  }, []);

  const resolvePerson = useCallback(
    async (senderId: string): Promise<Person | null> => {
      const hit = directoryRef.current.byUser.get(senderId);
      if (hit) return hit;
      // Unknown sender (likely a brand-new conversation): look the list up
      // again, but not on every message of a burst, and never for long.
      if (Date.now() - directoryRef.current.at > DIRECTORY_MISS_RETRY_MS) {
        await Promise.race([refreshDirectory(), sleep(RESOLVE_TIMEOUT_MS)]);
        return directoryRef.current.byUser.get(senderId) ?? null;
      }
      return null;
    },
    [refreshDirectory],
  );

  // ---- the single socket subscription --------------------------------------
  useEffect(() => {
    if (!socket || !user?.userId) return;

    const remember = (id: string) => {
      const seen = seenRef.current;
      seen.add(id);
      if (seen.size > SEEN_LIMIT) {
        const oldest = seen.values().next().value;
        if (oldest !== undefined) seen.delete(oldest);
      }
    };

    const admit = async (payload: ChatMessagePayload, msg: ChatMessage, senderId: string, requestId: string) => {
      const gate = await loadGate();
      if (!gateAllows(gate)) return;

      const fromPayload = payload.sender?.name
        ? { name: String(payload.sender.name), photo: String(payload.sender.profilePicture || "") }
        : null;
      if (fromPayload) directoryRef.current.byUser.set(senderId, fromPayload);
      const person = fromPayload ?? (await resolvePerson(senderId));

      // Things can change while awaiting: re-check before showing anything.
      if (!mountedRef.current || AppState.currentState !== "active") return;
      if (isActiveChat({ requestId, otherUserId: senderId })) return;

      enqueue({
        key: senderId,
        requestId,
        senderId,
        name: person?.name ?? "",
        photo: person?.photo ?? "",
        preview: bannerPreview(msg, tRef.current),
        at: msg.createdAt || new Date().toISOString(),
        count: 1,
      });
    };

    const onChatMessage = (payload: ChatMessagePayload) => {
      const me = userIdRef.current;
      const msg = payload?.message;
      if (!me || !msg?._id) return;
      const senderId = String(msg.senderId ?? "");
      if (!senderId || senderId === me) return; // own message
      if (msg.deletedForEveryone) return;
      const id = String(msg._id);
      if (seenRef.current.has(id)) return; // duplicate delivery (e.g. reconnect)
      remember(id);
      if (AppState.currentState !== "active") return; // background: the OS push covers it
      const requestId = String(payload.requestId ?? msg.requestId ?? "");
      if (!requestId) return;
      if (isActiveChat({ requestId, otherUserId: senderId })) return; // thread is on screen
      admit(payload, msg, senderId, requestId).catch(() => {});
    };

    socket.on("chat_message", onChatMessage);
    return () => {
      socket.off("chat_message", onChatMessage);
    };
  }, [socket, user?.userId, loadGate, resolvePerson, enqueue]);

  // Tell the foreground push handler whether this banner can currently show,
  // so the OS presentation is suppressed only when it would be a duplicate.
  useEffect(() => {
    if (!socket || !user?.userId) return;
    return registerBannerChannel(() => !!socket.connected && AppState.currentState === "active");
  }, [socket, user?.userId]);

  // Warm the gate so the first message of a session doesn't wait on a request.
  useEffect(() => {
    if (user?.userId) loadGate().catch(() => {});
  }, [user?.userId, loadGate]);

  // Leaving the foreground clears everything (a stale banner must not greet
  // the user on return); coming back re-reads preferences / OS permission.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        gateRef.current = null;
        if (userIdRef.current) loadGate().catch(() => {});
      } else {
        dismissAll();
      }
    });
    return () => sub.remove();
  }, [dismissAll, loadGate]);

  // Signed out: drop everything tied to the previous account.
  useEffect(() => {
    if (user?.userId) return;
    dismissAll();
    gateRef.current = null;
    seenRef.current.clear();
    directoryRef.current = { at: 0, byUser: new Map() };
  }, [user?.userId, dismissAll]);

  // Navigation side effects.
  useEffect(() => {
    // Preferences just changed on the screen the user is leaving -> re-read.
    if (prevPathRef.current === "/notification-preferences" && pathname !== "/notification-preferences") {
      gateRef.current = null;
      if (userIdRef.current) loadGate().catch(() => {});
    }
    prevPathRef.current = pathname;

    // The user opened the very conversation the banner is about (via the list,
    // a deep link ...): the banner is now redundant.
    const item = currentRef.current;
    if (!item) return;
    const id = setTimeout(() => {
      if (isActiveChat({ requestId: item.requestId, otherUserId: item.senderId })) dismissAll();
    }, 80);
    return () => clearTimeout(id);
  }, [pathname, dismissAll, loadGate]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearHideTimer();
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    };
  }, [clearHideTimer]);

  // ---- interactions -------------------------------------------------------
  const open = useCallback(() => {
    const item = currentRef.current;
    if (!item) return;
    hide();
    const target = { pathname: "/chat/[requestId]", params: { requestId: item.requestId } };
    const path = pathnameRef.current || "";
    // Already inside a (different) conversation: swap it instead of stacking
    // chat screens, so Back still returns to where the user came from.
    const inOtherChat = path.startsWith("/chat/") && !path.startsWith("/chat/shared-location");
    if (inOtherChat) routerRef.current.replace(target as any);
    else routerRef.current.push(target as any);
  }, [hide]);

  if (!current) return null;

  const hiddenOffset = insets.top + 140;
  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [-hiddenOffset, 0] });
  const opacity = slide.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] });
  const title = current.name || t("chatBannerNewMessage");
  const align = isRTL ? "right" : "left";

  return (
    <View pointerEvents="box-none" style={styles.layer}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[
          styles.slot,
          { top: insets.top + 8, opacity, transform: [{ translateY }, { scale: bump }] },
        ]}
      >
        <Pressable
          onPress={open}
          // Hold the timer while a finger is down so it can't vanish mid-tap.
          onPressIn={clearHideTimer}
          onPressOut={() => {
            if (shownRef.current) startHideTimer();
          }}
          accessibilityRole="button"
          accessibilityLabel={t("chatBannerOpenLabel").replace("{name}", title)}
          style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <UserAvatar
            uri={current.photo}
            name={current.name}
            size={42}
            fontSize={18}
            backgroundColor={theme.secondary}
            textColor="#fff"
            style={styles.avatar}
          />
          <View style={styles.body}>
            <Text
              numberOfLines={1}
              style={[typography.bodyBold, { color: theme.textPrimary, textAlign: align }]}
            >
              {title}
            </Text>
            <Text
              numberOfLines={2}
              style={{ color: theme.textSecondary, marginTop: 2, textAlign: align, ...textScale("label") }}
            >
              {current.preview}
            </Text>
          </View>
          <View style={styles.meta}>
            <Text style={{ color: theme.textSecondary, ...textScale("bodySmall") }}>{formatClock(current.at)}</Text>
            {current.count > 1 && (
              <View
                accessibilityLabel={t("chatBannerMoreCount").replace("{n}", String(current.count))}
                style={[styles.count, { backgroundColor: theme.accent }]}
              >
                <Text style={{ color: "#fff", ...textStyle("bodySmall", "bold") }}>
                  {current.count > 99 ? "99+" : current.count}
                </Text>
              </View>
            )}
          </View>
          <Pressable
            onPress={hide}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t("chatBannerDismissLabel")}
            style={styles.close}
          >
            <Icon name="close" size="medium" tone="secondary" />
          </Pressable>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Above screens and modals-in-tree, below the full-screen incoming-call
  // overlay (zIndex/elevation 9999) which must always win.
  layer: { ...StyleSheet.absoluteFillObject, zIndex: 9000, elevation: 9000 },
  slot: { position: "absolute", left: 12, right: 12, alignItems: "center" },
  card: {
    width: "100%",
    maxWidth: 560,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: radii.lg,
    borderWidth: 1,
    shadowColor: "#0B1220",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: Platform.OS === "android" ? 6 : 0,
  },
  avatar: { marginRight: 12 },
  body: { flex: 1, minWidth: 0 },
  meta: { alignItems: "flex-end", marginLeft: 8, flexShrink: 0 },
  count: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    marginTop: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  close: { padding: 8, marginLeft: 2 },
});
