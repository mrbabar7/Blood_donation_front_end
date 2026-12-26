// In-app notification while the app is open (requests, commitments, donor alerts).
// It listens to the event that already fills the inbox, so nothing is fetched or polled,
// and shows only what the server marks as important for this person. The rules (priority,
// one per request, how long) are in utils/notificationBanner.ts; the phone's own
// notification for the same event is hidden by services/foregroundNotifications.ts.
// Chat messages keep their own banner; both share one place on the screen.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Pressable, StyleSheet, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppText from "./AppText";
import Icon from "./Icon";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { useLanguage } from "../context/LanguageContext";
import { useRole } from "../context/RoleContext";
import { useNotificationActions } from "../context/NotificationsContext";
import { useAppSelector, useAppStore } from "../store";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { loadNotificationGate } from "../services/notificationGate";
import { registerBannerChannel } from "../utils/chatPresence";
import { freeBannerSlot, takeBannerSlot } from "../utils/bannerSlot";
import { enqueueNotificationTap } from "../utils/notificationRouting";
import { isKnownRoute } from "../utils/notificationLinks";
import { notificationKind } from "../utils/notificationKind";
import { addWaiting, BannerAction, BannerEvent, BannerNotice, dropRead, dropSubject, isOnScreen, NOTICE_MS, prefsAllow, subjectOf, takeNext, toNotice } from "../utils/notificationBanner";
import { useDesign } from "../theme/redesign";
import { cardDepth } from "../theme/depth";

const IN_MS = 240;
const OUT_MS = 180;
const SEEN_LIMIT = 100;
const ACTION_KEY: Record<BannerAction, string> = { view: "noticeView", respond: "noticeRespond", donor: "noticeDonor", find: "noticeFind" };

export default function LifecycleNotificationBannerHost() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as never);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const { role } = useRole();
  const socket = useSocket();
  const store = useAppStore();
  const { markRead } = useNotificationActions();
  const still = useReduceMotion();

  const [current, setCurrent] = useState<BannerNotice | null>(null);
  const currentRef = useRef<BannerNotice | null>(null);
  const leaving = useRef(false);
  const waiting = useRef<BannerNotice[]>([]);
  const seen = useRef<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef({ pathname, still });
  live.current = { pathname, still };
  const slide = useRef(new Animated.Value(0)).current;

  const stopTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const showNextRef = useRef<() => void>(() => {});

  const hide = useCallback(() => {
    stopTimer();
    if (!currentRef.current || leaving.current) return;
    leaving.current = true;
    slide.stopAnimation();
    Animated.timing(slide, { toValue: 0, duration: live.current.still ? 0 : OUT_MS, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => {
      leaving.current = false;
      currentRef.current = null;
      setCurrent(null);
      freeBannerSlot("notice"); // a waiting chat message goes first
      showNextRef.current();
    });
  }, [slide, stopTimer]);

  const startTimer = useCallback(() => {
    stopTimer();
    const notice = currentRef.current;
    if (notice) timer.current = setTimeout(hide, notice.high ? NOTICE_MS.high : NOTICE_MS.normal);
  }, [hide, stopTimer]);

  const showNext = useCallback(() => {
    if (currentRef.current || !waiting.current.length || AppState.currentState !== "active") return;
    if (!takeBannerSlot("notice", () => showNextRef.current())) return;
    const { items, readIds } = store.getState().notifications;
    const read = [...Object.keys(readIds), ...items.filter((it) => it.isRead).map((it) => it._id)];
    const { next, rest } = takeNext(dropRead(waiting.current, read).filter((w) => !isOnScreen(w, live.current.pathname)), Date.now());
    waiting.current = rest;
    if (!next) return freeBannerSlot("notice");
    currentRef.current = next;
    setCurrent(next);
    slide.setValue(live.current.still ? 1 : 0);
    if (!live.current.still) Animated.timing(slide, { toValue: 1, duration: IN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    startTimer();
    AccessibilityInfo.announceForAccessibility?.([next.title, next.message].filter(Boolean).join(". "));
  }, [slide, startTimer, store]);
  showNextRef.current = showNext;

  const clear = useCallback(() => {
    waiting.current = [];
    hide();
  }, [hide]);

  useEffect(() => {
    if (!socket || !user?.userId) return;
    let on = true;
    const onNew = async (event: BannerEvent) => {
      const id = String(event?._id ?? "");
      if (!id || seen.current.has(id)) return; // delivered twice (reconnect)
      seen.current.add(id);
      if (seen.current.size > SEEN_LIMIT) seen.current.delete(seen.current.values().next().value as string);

      // Whatever just happened to this request, an older banner about it is out of date
      const subject = subjectOf(event);
      waiting.current = dropSubject(waiting.current, subject);
      if (currentRef.current?.subject === subject) hide();

      const notice = toNotice(event, Date.now());
      if (!notice || AppState.currentState !== "active") return; // away: the push covers it
      const gate = await loadNotificationGate();
      if (!on || gate.osDenied || !prefsAllow(event, gate.prefs) || AppState.currentState !== "active") return;
      waiting.current = addWaiting(waiting.current, notice);
      // Something that matters more does not wait behind an ordinary one
      if (notice.high && currentRef.current && !currentRef.current.high) hide();
      showNext();
    };
    socket.on("new_notification_received", onNew);
    const release = registerBannerChannel(() => !!socket.connected && AppState.currentState === "active", "notice");
    return () => {
      on = false;
      socket.off("new_notification_received", onNew);
      release();
    };
  }, [socket, user?.userId, hide, showNext]);

  // Read in the inbox, on another phone, or by acting on the request
  const read = useAppSelector((s) => {
    const n = s.notifications;
    return !!current && (!!n.readIds[current.id] || n.items.some((it) => it._id === current.id && it.isRead));
  });
  useEffect(() => {
    if (read) hide();
  }, [read, hide]);

  // The request it is about was opened another way
  useEffect(() => {
    if (currentRef.current && isOnScreen(currentRef.current, pathname)) hide();
  }, [pathname, hide]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => state !== "active" && clear());
    return () => sub.remove();
  }, [clear]);

  useEffect(() => {
    if (user?.userId) return;
    clear();
    seen.current.clear();
  }, [user?.userId, clear]);

  useEffect(() => () => {
    stopTimer();
    freeBannerSlot("notice");
  }, [stopTimer]);

  if (!current) return null;

  const open = () => {
    hide();
    if (enqueueNotificationTap({ ...current.event.data, link: current.link, notificationId: current.id }, "banner")) return;
    markRead(current.id);
    if (isKnownRoute(current.link)) router.push(current.link as never);
  };

  const kind = notificationKind(current.event);
  const look: { bg: string; fg: string; icon: MaterialSymbolName } =
    kind === "accepted" ? { bg: d.okBg, fg: d.okIcon, icon: "checkCircle" }
      : kind === "attention" ? { bg: d.warnBg, fg: d.warnIcon, icon: "hourglass" }
        : { bg: d.redTint, fg: d.red, icon: "bloodtype" };
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  // Only worth saying when it belongs to the mode the user is not in
  const other = current.role && role && current.role !== role ? tr(current.role === "donor" ? "noticeAsDonor" : "noticeAsSeeker") : "";
  const action = tr(ACTION_KEY[current.action]);

  return (
    <View pointerEvents="box-none" style={styles.layer}>
      <Animated.View
        accessibilityLiveRegion={current.high ? "assertive" : "polite"}
        style={[styles.slot, { top: insets.top + 8, opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }] }]}
      >
        <Pressable
          testID="notice-banner"
          accessibilityRole="button"
          accessibilityLabel={[other, current.title, current.message, action].filter(Boolean).join(". ")}
          onPress={open}
          onPressIn={stopTimer}
          onPressOut={() => !leaving.current && startTimer()}
          style={({ pressed }) => [
            cardDepth(d.dark, 3),
            styles.card,
            { flexDirection: row, backgroundColor: pressed ? d.canvasAlt : d.surface, borderColor: d.border },
          ]}
        >
          <View style={[styles.icon, { backgroundColor: look.bg }]}>
            <Icon symbol={look.icon} size={20} color={look.fg} />
          </View>
          <View style={styles.body}>
            {other ? <AppText variant="caption" weight="bold" style={{ color: d.teal, textAlign: align }}>{other}</AppText> : null}
            <AppText testID="notice-title" variant="label" weight="bold" numberOfLines={2} style={{ color: d.ink, textAlign: align }}>{current.title}</AppText>
            {current.message ? <AppText variant="caption" numberOfLines={2} style={{ color: d.text2, textAlign: align, marginTop: 2 }}>{current.message}</AppText> : null}
            {current.high ? (
              <View style={{ flexDirection: row, marginTop: 8 }}>
                <View testID="notice-action" style={{ backgroundColor: d.teal, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 }}>
                  <AppText variant="caption" weight="bold" style={{ color: d.onTeal }}>{action}</AppText>
                </View>
              </View>
            ) : null}
          </View>
          <Pressable testID="notice-dismiss" onPress={hide} hitSlop={6} accessibilityRole="button" accessibilityLabel={tr("noticeDismiss")} style={styles.close}>
            <Icon name="close" size={18} color={d.muted} />
          </Pressable>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Same layer as the chat banner: above screens, below an incoming call
  layer: { ...StyleSheet.absoluteFillObject, zIndex: 9000, elevation: 9000 },
  slot: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  card: { width: "100%", maxWidth: 520, alignItems: "flex-start", gap: 10, padding: 12, borderRadius: 18, borderWidth: 1 },
  icon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, minWidth: 0 },
  close: { width: 36, height: 36, alignItems: "center", justifyContent: "center", marginTop: -4 },
});
