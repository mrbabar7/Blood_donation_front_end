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
import { useAppTheme } from "../theme/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import type { ChatMessage } from "../api/chats";
import { previewOf } from "../chat/model";
import { useChatText } from "../i18n/chatTranslations";
import { loadNotificationGate, NotificationGate, resetNotificationGate } from "../services/notificationGate";
import { freeBannerSlot, takeBannerSlot } from "../utils/bannerSlot";
import { isActiveChat, registerBannerChannel, setChatBannerLive } from "../utils/chatPresence";
import { CHAT_KEY, enqueueChatTap } from "../utils/notificationRouting";
import { radii, typography } from "../theme/tokens";
import { textScale, textStyle, sansWeight } from "../theme/typography";
import { chatClock } from "../chat/context";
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
// chat UI already uses ("chat:message", sent to every device of everyone in the
// conversation; it carries the sender's name and photo). It does not poll, does not read the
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
// delivery; the conversation is muted; the app is not in the foreground; the conversation is on screen;
// "Chat messages" is switched off in Notification preferences (same rule the
// server uses to hold back chat pushes); or the OS
// notification permission is denied.
//
// The banner is silent and does no haptics on purpose: the OS already plays the
// channel sound for the fallback case, sound/vibration are subject to the
// device's silent/DND settings, and an ordinary message must not feel like a
// "success" event.
// ============================================================================

const BANNER_VISIBLE_MS = 4000; // auto-dismiss
const COALESCE_MS = 250; // collapse a burst into one render
const SEEN_LIMIT = 100;
const SLIDE_IN_MS = 260;
const SLIDE_OUT_MS = 200;

type ChatMessagePayload = {
  key?: string;
  message?: ChatMessage;
  sender?: { name?: string; photo?: string };
  muted?: boolean;
};

type BannerItem = {
  key: string; // the conversation
  name: string; // "" -> unknown, title falls back to a generic label
  photo: string;
  preview: string;
  at: string; // ISO time of the latest message in this banner
  count: number; // messages folded into this banner
};

const gateAllows = (g: NotificationGate) => !g.osDenied && g.prefs?.chatMessages !== false;

// Same-conversation items fold into one (latest content, summed count);
// different conversations: the newer item simply replaces the older one.
const mergeItems = (base: BannerItem | null, next: BannerItem): BannerItem => {
  if (!base || base.key !== next.key) return next;
  const newer = new Date(next.at).getTime() >= new Date(base.at).getTime();
  const latest = newer ? next : base;
  return { ...latest, name: latest.name || base.name || next.name, photo: latest.photo || base.photo || next.photo, count: base.count + next.count };
};

export default function ChatMessageBannerHost() {
  const { theme } = useAppTheme();
  const { t, isRTL, language } = useChatText();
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
        freeBannerSlot("chat");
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
    if (!item || !mountedRef.current) return;
    // Another notification is on screen: this one follows when it leaves
    if (!takeBannerSlot("chat", () => flushRef.current())) return;
    pendingRef.current = null;
    if (isActiveChat(item.key)) {
      if (!shownRef.current) freeBannerSlot("chat");
      return;
    }
    present(item);
  }, [present]);
  const flushRef = useRef(flush);
  flushRef.current = flush;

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

    const onMessage = async ({ key, message: m, sender, muted }: ChatMessagePayload) => {
      if (!userIdRef.current || !key || !CHAT_KEY.test(key) || !m?.id) return;
      if (m.from !== "them" || m.type === "deleted" || muted) return;
      if (seenRef.current.has(m.id)) return; // duplicate delivery (e.g. reconnect)
      remember(m.id);
      // In the background the phone's own notification covers it
      if (AppState.currentState !== "active" || isActiveChat(key)) return;
      const gate = await loadNotificationGate();
      // Things can change while awaiting: check again before showing anything
      // The chat list shows a new message itself
      if (pathnameRef.current === "/chats") return;
      if (!gateAllows(gate) || !mountedRef.current || AppState.currentState !== "active" || isActiveChat(key)) return;
      const say = tRef.current;
      const p = previewOf(m);
      enqueue({
        key,
        name: sender?.name || m.senderName || "",
        photo: sender?.photo || "",
        preview: gate.prefs?.messagePreviews === false ? say("chatNotifHidden") : `${m.type === "image" ? "📷 " : m.type === "location" ? "📍 " : ""}${p.key ? say(p.key) : p.text}`,
        at: m.createdAt,
        count: 1,
      });
    };
    const listener = (p: ChatMessagePayload) => void onMessage(p ?? {}).catch(() => {});
    socket.on("chat:message", listener);
    return () => {
      socket.off("chat:message", listener);
    };
  }, [socket, user?.userId, enqueue]);

  // Tell the foreground push handler whether this banner can currently show,
  // so the OS presentation is suppressed only when it would be a duplicate.
  useEffect(() => {
    if (!socket || !user?.userId) return;
    const live = () => setChatBannerLive(!!socket.connected);
    live();
    socket.on("connect", live);
    socket.on("disconnect", live);
    const unregister = registerBannerChannel(() => !!socket.connected && AppState.currentState === "active");
    return () => {
      unregister();
      socket.off("connect", live);
      socket.off("disconnect", live);
      setChatBannerLive(false);
    };
  }, [socket, user?.userId]);

  // Warm the gate so the first message of a session doesn't wait on a request.
  useEffect(() => {
    if (user?.userId) loadNotificationGate().catch(() => {});
  }, [user?.userId]);

  // Leaving the foreground clears everything (a stale banner must not greet
  // the user on return); coming back re-reads preferences / OS permission.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        resetNotificationGate();
        if (userIdRef.current) loadNotificationGate().catch(() => {});
      } else {
        dismissAll();
      }
    });
    return () => sub.remove();
  }, [dismissAll]);

  // Signed out: drop everything tied to the previous account.
  useEffect(() => {
    if (user?.userId) return;
    dismissAll();
    resetNotificationGate();
    seenRef.current.clear();
  }, [user?.userId, dismissAll]);

  // Navigation side effects.
  useEffect(() => {
    // Preferences just changed on the screen the user is leaving -> re-read.
    if (prevPathRef.current === "/notification-preferences" && pathname !== "/notification-preferences") {
      resetNotificationGate();
      if (userIdRef.current) loadNotificationGate().catch(() => {});
    }
    prevPathRef.current = pathname;

    // The user opened the very conversation the banner is about (via the list,
    // a deep link ...): the banner is now redundant.
    const item = currentRef.current;
    if (!item) return;
    const id = setTimeout(() => {
      if (isActiveChat(item.key)) dismissAll();
    }, 80);
    return () => clearTimeout(id);
  }, [pathname, dismissAll]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearHideTimer();
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      freeBannerSlot("chat");
    };
  }, [clearHideTimer]);

  // ---- interactions -------------------------------------------------------
  // Tapping the banner goes through the same central router as every other
  // chat notification (access re-checked with the server before opening).
  const open = useCallback(() => {
    const item = currentRef.current;
    if (!item) return;
    hide();
    enqueueChatTap({ type: "chat_v2", key: item.key }, "banner");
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
            <Text style={{ color: theme.textSecondary, ...textScale("bodySmall") }}>{chatClock(Date.parse(current.at), language === "ur" ? "ur" : "en")}</Text>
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
