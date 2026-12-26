import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  Pressable,
  Linking,
  AppState,
  Animated,
  BackHandler,
  LayoutAnimation,
  Platform,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Swipeable } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import { useNotifications, AppNotification } from "../../src/context/NotificationsContext";
import { isKnownRoute } from "../../src/utils/notificationLinks";
import { enqueueNotificationTap } from "../../src/utils/notificationRouting";
import { isRequestKind, notificationKind, type NotificationKind } from "../../src/utils/notificationKind";
import { timeAgo } from "../../src/utils/timeAgo";
import { useDesign } from "../../src/theme/redesign";
import { F } from "../../src/theme/fonts";
import { MaterialSymbolName } from "../../src/theme/materialSymbolPaths";
import { Card, SmallButton, TabHeader } from "../../src/components/DesignKit";
import { textStyle, textScale } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";
import Skeleton from "../../src/components/Skeleton";

type Kind = NotificationKind;

type RowTone = { bg: string; fg: string; icon: MaterialSymbolName };

type RowProps = {
  item: AppNotification;
  tone: RowTone;
  kind: Kind;
  selecting: boolean;
  selected: boolean;
  onOpen: (n: AppNotification) => void;
  onMarkRead: (id: string) => void;
  onEnterSelection: (id: string) => void;
  onToggle: (id: string) => void;
  onSwipeDelete: (id: string) => void;
  onSwipeOpen: (ref: Swipeable | null) => void;
};

// One notification row. Memoised: it only re-renders when ITS item, selection
// state or tone changes, so toggling one checkbox in a long list stays cheap.
const NotificationRow = React.memo(function NotificationRow(p: RowProps) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const ref = useRef<Swipeable>(null);
  const isOpen = useRef(false);
  const n = p.item;
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  const renderRight = () => (
    <Pressable
      onPress={() => {
        ref.current?.close();
        p.onSwipeDelete(n._id);
      }}
      accessibilityRole="button"
      accessibilityLabel={t("delete")}
      style={[styles.swipeDelete, { backgroundColor: d.red }]}
    >
      <Icon name="trash-outline" size="medium" tone="white" />
      <Text style={styles.swipeDeleteText}>{t("delete")}</Text>
    </Pressable>
  );

  const onPress = () => {
    if (p.selecting) return p.onToggle(n._id);
    // A tap on a row that is swiped open just closes it - never navigates.
    if (isOpen.current) return ref.current?.close();
    p.onOpen(n);
  };

  return (
    <Swipeable
      ref={ref}
      enabled={!p.selecting}
      renderRightActions={renderRight}
      overshootRight={false}
      friction={2}
      rightThreshold={48}
      onSwipeableWillOpen={() => p.onSwipeOpen(ref.current)}
      onSwipeableOpen={() => {
        isOpen.current = true;
      }}
      onSwipeableClose={() => {
        isOpen.current = false;
      }}
    >
      <Pressable
        onPress={onPress}
        onLongPress={() => !p.selecting && p.onEnterSelection(n._id)}
        delayLongPress={350}
        accessibilityRole={p.selecting ? "checkbox" : "button"}
        accessibilityState={p.selecting ? { checked: p.selected } : undefined}
        style={{
          flexDirection: rowDir,
          alignItems: "flex-start",
          paddingVertical: 14,
          paddingHorizontal: 16,
          backgroundColor: p.selected
            ? d.tealTint
            : n.isRead
              ? d.surface
              : d.dark
                ? d.canvasAlt
                : "#F7FBFA",
        }}
      >
        {p.selecting && (
          <View style={[{ height: 38, justifyContent: "center" }, isRTL ? { marginLeft: 12 } : { marginRight: 12 }]}>
            <Icon
              name={p.selected ? "checkmark-circle" : "ellipse-outline"}
              size="medium"
              color={p.selected ? d.teal : d.muted}
            />
          </View>
        )}
        <View style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: p.tone.bg, alignItems: "center", justifyContent: "center" }}>
          <Icon symbol={p.tone.icon} size="medium" color={p.tone.fg} />
        </View>
        <View style={[{ flex: 1 }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}>
          {n.title ? (
            <Text style={{ fontFamily: n.isRead ? F.sansMed : F.sansSemi, ...textScale("body"), color: d.ink, textAlign: align }}>
              {n.title}
            </Text>
          ) : null}
          <Text
            style={
              n.title
                ? { ...textStyle("body"), color: d.text2, marginTop: 2, textAlign: align }
                : { fontFamily: n.isRead ? F.sansMed : F.sansSemi, ...textScale("body"), color: d.ink, textAlign: align }
            }
          >
            {n.message}
          </Text>
          <Text style={{ ...textStyle("bodySmall"), color: d.muted, marginTop: 4, textAlign: align }}>
            {n.data?.party ? `${n.data.party} · ${timeAgo(n.createdAt, t)}` : timeAgo(n.createdAt, t)}
          </Text>
          {p.kind === "emergency" && !n.isRead && !p.selecting && (
            <View style={{ flexDirection: rowDir, marginTop: 10 }}>
              <SmallButton label={t("iCanHelp")} variant="primary" height={36} style={{ borderRadius: 14, paddingHorizontal: 14 }} onPress={() => p.onOpen(n)} />
              <View style={{ width: 8 }} />
              <SmallButton label={t("notNow")} variant="outline" height={36} style={{ borderRadius: 14, paddingHorizontal: 14 }} onPress={() => p.onMarkRead(n._id)} />
            </View>
          )}
        </View>
        {!n.isRead && !p.selecting && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: d.teal, marginTop: 8, marginLeft: 8 }} />}
      </Pressable>
    </Swipeable>
  );
});

// Notifications / Alerts — layout measured from the redesign PDF, screen 23.
export default function Alerts() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { notifications, status, unreadCount, hasMore, loadingMore, moreFailed, refresh, loadMore, markAllRead, markRead, removeMany, removeAll } =
    useNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"all" | "requests" | "community">("all");
  const [pushBlocked, setPushBlocked] = useState(false);

  // Selection mode + bulk delete state.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const deletingRef = useRef(false); // blocks repeated taps while a delete is in flight
  const openSwipe = useRef<Swipeable | null>(null);

  // Brief toast (auto-hides; no Undo - deletion is immediate on the backend).
  const [toast, setToast] = useState<{ msg: string; error: boolean } | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback(
    (msg: string, error = false) => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      setToast({ msg, error });
      Animated.timing(toastAnim, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      toastTimer.current = setTimeout(() => {
        Animated.timing(toastAnim, { toValue: 0, duration: 220, useNativeDriver: true }).start(({ finished }) => {
          if (finished) setToast(null);
        });
      }, 2600);
    },
    [toastAnim],
  );
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const checkPermission = useCallback(async () => {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      setPushBlocked(status !== "granted");
    } catch {
      setPushBlocked(false);
    }
  }, []);

  useEffect(() => {
    checkPermission();
    // Coming back from the system settings screen re-checks the permission.
    const sub = AppState.addEventListener("change", (s) => s === "active" && checkPermission());
    return () => sub.remove();
  }, [checkPermission]);

  const onRefresh = async () => {
    setRefreshing(true);
    // Pull-to-refresh starts over from the newest page (a plain refresh keeps scrolled pages).
    await refresh({ reset: true });
    setRefreshing(false);
  };

  const openNotification = useCallback(
    (n: AppNotification) => {
      if (!n.isRead) markRead(n._id);
      // Request notifications: same role-aware path as a push tap (cross-mode
      // prompt, authoritative lookup, exact request). Older notifications without
      // the routing data fall through to the plain link below.
      if (enqueueNotificationTap({ ...(n.data ?? {}), link: n.link || n.data?.link, notificationId: n._id }, "inbox")) return;
      const link = n.link || n.data?.link;
      if (!link) return;
      if (!isKnownRoute(link)) {
        // Stale/unrecognized route from an older notification — fail safe instead
        // of letting expo-router surface an unmatched-route error to the user.
        console.warn(`[alerts] Notification ${n._id} points to an unknown route: ${link}`);
        return;
      }
      const params = n.data?.params;
      if (params && Object.keys(params).length > 0) {
        router.push({ pathname: link as any, params });
      } else {
        router.push(link as any);
      }
    },
    [markRead, router],
  );

  const data = useMemo(
    () =>
      notifications.filter((n) => {
        if (tab === "all") return true;
        const k = notificationKind(n);
        return tab === "requests" ? isRequestKind(k) : k === "community" || k === "eligibility";
      }),
    [notifications, tab]
  );

  const tone = useMemo<Record<Kind, RowTone>>(
    () => ({
      accepted: { bg: d.okBg, fg: d.okIcon, icon: "checkCircle" },
      attention: { bg: d.warnBg, fg: d.warnIcon, icon: "hourglass" },
      request: { bg: d.infoBg, fg: d.infoIcon, icon: "bloodtype" },
      emergency: { bg: d.redTint, fg: d.red, icon: "emergency" },
      eligibility: { bg: d.infoBg, fg: d.infoIcon, icon: "eventAvailable" },
      community: { bg: d.warnBg, fg: d.warnIcon, icon: "groups" },
      info: { bg: d.infoBg, fg: d.infoIcon, icon: "notifications" },
    }),
    [d],
  );

  // ----- selection ----------------------------------------------------------
  const closeOpenSwipe = useCallback(() => {
    openSwipe.current?.close();
    openSwipe.current = null;
  }, []);

  const onSwipeOpen = useCallback((ref: Swipeable | null) => {
    // Only one row stays swiped open at a time.
    if (openSwipe.current && openSwipe.current !== ref) openSwipe.current.close();
    openSwipe.current = ref;
  }, []);

  const enterSelection = useCallback(
    (id: string) => {
      closeOpenSwipe();
      setSelecting(true);
      setSelected(new Set([id]));
    },
    [closeOpenSwipe],
  );

  const exitSelection = useCallback(() => {
    setSelecting(false);
    setSelected(new Set());
  }, []);

  const toggleSelected = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Drop selections for rows that disappeared (socket/refetch/delete) and leave
  // selection mode when there is nothing left to select.
  useEffect(() => {
    if (!selecting) return;
    if (notifications.length === 0) return exitSelection();
    const live = new Set(notifications.map((n) => n._id));
    setSelected((prev) => {
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => (live.has(id) ? next.add(id) : (changed = true)));
      return changed ? next : prev;
    });
  }, [notifications, selecting, exitSelection]);

  // Android back button leaves selection mode first.
  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      exitSelection();
      return true;
    });
    return () => sub.remove();
  }, [selecting, exitSelection]);

  // A filtered tab (Requests / Community) can show only a few of the loaded rows; keep pulling older
  // pages until it fills the screen or the inbox is exhausted. (onEndReached alone would not
  // re-fire when a page adds no row for this tab.)
  useEffect(() => {
    if (tab !== "all" && status === "loaded" && hasMore && !loadingMore && !moreFailed && data.length < 8) loadMore();
  }, [tab, status, hasMore, loadingMore, moreFailed, data.length, loadMore]);

  const allVisibleSelected = data.length > 0 && data.every((n) => selected.has(n._id));
  const toggleSelectAll = () =>
    setSelected(allVisibleSelected ? new Set() : new Set(data.map((n) => n._id)));

  // ----- deletion -----------------------------------------------------------
  const runDelete = useCallback(
    async (kind: "ids" | "all", ids: string[]) => {
      if (deletingRef.current) return;
      deletingRef.current = true;
      closeOpenSwipe();
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      try {
        const ok = kind === "all" ? await removeAll() : await removeMany(ids);
        if (!ok) showToast(t("notifDeleteFailed"), true);
        else if (kind === "all") showToast(t("notifAllDeleted"));
        else if (ids.length === 1) showToast(t("notifDeletedOne"));
        else showToast(t("notifDeletedMany").replace("{n}", String(ids.length)));
      } finally {
        deletingRef.current = false;
      }
    },
    [closeOpenSwipe, removeAll, removeMany, showToast, t],
  );

  const onSwipeDelete = useCallback((id: string) => runDelete("ids", [id]), [runDelete]);

  const confirmDeleteSelected = () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    alert(t("delete"), t("notifDeleteSelectedTitle").replace("{n}", String(ids.length)), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("delete"),
        style: "destructive",
        onPress: () => {
          exitSelection();
          runDelete("ids", ids);
        },
      },
    ]);
  };

  const confirmDeleteAll = () =>
    alert(t("notifDeleteAllAction"), t("notifDeleteAllConfirm"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("notifDeleteAllAction"),
        style: "destructive",
        onPress: () => {
          exitSelection();
          runDelete("all", []);
        },
      },
    ]);

  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const actionGap = isRTL ? { marginRight: 14 } : { marginLeft: 14 };

  const renderItem = useCallback(
    ({ item }: { item: AppNotification }) => {
      const kind = notificationKind(item);
      return (
        <NotificationRow
          item={item}
          kind={kind}
          tone={tone[kind]}
          selecting={selecting}
          selected={selected.has(item._id)}
          onOpen={openNotification}
          onMarkRead={markRead}
          onEnterSelection={enterSelection}
          onToggle={toggleSelected}
          onSwipeDelete={onSwipeDelete}
          onSwipeOpen={onSwipeOpen}
        />
      );
    },
    [tone, selecting, selected, openNotification, markRead, enterSelection, toggleSelected, onSwipeDelete, onSwipeOpen],
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      {selecting ? (
        <View style={{ backgroundColor: d.surface, borderBottomWidth: 1, borderBottomColor: d.borderSoft, paddingTop: insets.top }}>
          <View style={{ flexDirection: rowDir, alignItems: "center", minHeight: 42, paddingHorizontal: 16 }}>
            <Pressable
              onPress={exitSelection}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t("notifCancelSelection")}
            >
              <Icon symbol="close" size="medium" tone="primary" />
            </Pressable>
            <Text
              numberOfLines={1}
              accessibilityRole="header"
              style={[
                { flex: 1, ...textStyle("bodyLarge", "semibold"), color: d.ink, textAlign: align },
                isRTL ? { marginRight: 12 } : { marginLeft: 12 },
              ]}
            >
              {t("notifSelectedCount").replace("{n}", String(selected.size))}
            </Text>
            <Text
              onPress={toggleSelectAll}
              suppressHighlighting
              style={{ ...textStyle("label", "semibold"), color: d.teal }}
            >
              {allVisibleSelected ? t("notifDeselectAll") : t("notifSelectAll")}
            </Text>
            <Pressable
              onPress={confirmDeleteSelected}
              disabled={selected.size === 0}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t("delete")}
              style={[actionGap, { opacity: selected.size === 0 ? 0.4 : 1 }]}
            >
              <Icon name="trash-outline" size="medium" color={d.red} />
            </Pressable>
          </View>
        </View>
      ) : (
        <TabHeader
          title={t("notificationsTitle")}
          right={
            <View style={{ flexDirection: rowDir, alignItems: "center" }}>
              {unreadCount > 0 ? (
                <Text onPress={markAllRead} suppressHighlighting style={{ ...textStyle("label", "semibold"), color: d.teal }}>
                  {t("markAllRead")}
                </Text>
              ) : null}
              {notifications.length > 0 ? (
                <>
                  <Text
                    onPress={() => setSelecting(true)}
                    suppressHighlighting
                    style={[{ ...textStyle("label", "semibold"), color: d.teal }, unreadCount > 0 ? actionGap : null]}
                  >
                    {t("notifSelect")}
                  </Text>
                  <Pressable
                    onPress={confirmDeleteAll}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t("notifDeleteAll")}
                    style={actionGap}
                  >
                    <Icon name="trash-outline" size="medium" tone="secondary" />
                  </Pressable>
                </>
              ) : null}
            </View>
          }
          tabs={[
            { key: "all", label: `${t("allWord")}${unreadCount > 0 ? ` · ${unreadCount}` : ""}` },
            { key: "requests", label: t("tabRequests") },
            { key: "community", label: t("notifSecCommunity") },
          ]}
          activeTab={tab}
          onTab={(k) => setTab(k as any)}
        />
      )}
      <FlatList
        data={data}
        keyExtractor={(n) => n._id}
        extraData={selected}
        style={{ flex: 1, backgroundColor: d.canvas }}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        // Rows have variable height (message length, emergency buttons, Urdu
        // wrapping), so getItemLayout is deliberately NOT used - a fixed
        // measurement would be wrong. Clipping detached views is disabled on
        // Android, where it can leave swiped/removed rows blank.
        removeClippedSubviews={Platform.OS !== "android"}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={closeOpenSwipe}
        ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: d.divider }} />}
        ListEmptyComponent={
          status === "idle" ? (
            // First fetch still in flight: skeleton rows, never "all caught up".
            <View>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={{ flexDirection: rowDir, alignItems: "flex-start", padding: 16 }}>
                  <Skeleton width={38} height={38} radius={13} />
                  <View style={[{ flex: 1 }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}>
                    <Skeleton width="85%" height={14} style={{ marginBottom: 8 }} />
                    <Skeleton width="30%" height={11} />
                  </View>
                </View>
              ))}
            </View>
          ) : status === "error" ? (
            <View style={{ padding: 17 }}>
              <Card>
                <View style={{ alignItems: "center", padding: 20 }}>
                  <Icon name="cloud-offline-outline" size={30} tone="secondary" style={{ marginBottom: 10 }} />
                  <Text style={{ ...textStyle("button"), color: d.ink, textAlign: "center", marginBottom: 4 }}>
                    {t("notifLoadErrorTitle")}
                  </Text>
                  <Text style={{ ...textStyle("body"), color: d.text2, textAlign: "center", marginBottom: 12 }}>
                    {t("donorsLoadErrorBody")}
                  </Text>
                  <SmallButton label={t("retryLabel")} variant="outline" ink height={40} onPress={refresh} />
                </View>
              </Card>
            </View>
          ) : (
            <View style={{ padding: 17 }}>
              <Card>
                <Text style={{ ...textStyle("body"), color: d.text2, padding: 15 }}>{t("allCaughtUp")}</Text>
              </Card>
            </View>
          )
        }
        ListFooterComponent={
          <>
            {notifications.length > 0 ? (
              loadingMore ? (
                // Small footer spinner: the rows above stay exactly as they are.
                <View style={{ paddingVertical: 14, alignItems: "center" }} accessibilityLabel={t("listLoadingMoreLabel")}>
                  <ActivityIndicator size="small" color={d.teal} />
                </View>
              ) : moreFailed ? (
                <Pressable onPress={loadMore} accessibilityRole="button" style={{ paddingVertical: 14, alignItems: "center" }}>
                  <Text style={{ ...textStyle("label", "semibold"), color: d.teal }}>{t("listLoadMoreFailed")}</Text>
                </Pressable>
              ) : !hasMore && notifications.length > 15 ? (
                <Text style={{ ...textStyle("label", "regular"), color: d.text2, textAlign: "center", paddingVertical: 14 }}>
                  {t("notificationsEndOfList")}
                </Text>
              ) : null
            ) : null}
            {pushBlocked ? (
            <View style={{ paddingHorizontal: 17, paddingTop: 14, borderTopWidth: data.length ? 1 : 0, borderTopColor: d.divider }}>
              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: "flex-start",
                  backgroundColor: d.canvasAlt,
                  borderColor: d.borderSoft,
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 14,
                }}
              >
                <Icon symbol="notificationsOff" size="small" color={d.warnIcon} />
                <View style={[{ flex: 1 }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
                  <Text style={{ ...textStyle("label", "semibold"), color: d.ink, textAlign: align }}>{t("pushBlockedTitle")}</Text>
                  <Text style={{ ...textStyle("bodySmall"), color: d.text2, marginTop: 5, textAlign: align }}>
                    {t("pushBlockedBody")}
                  </Text>
                  <Text
                    onPress={() => Linking.openSettings()}
                    suppressHighlighting
                    style={{ ...textStyle("label", "semibold"), color: d.teal, marginTop: 8, textAlign: align }}
                  >
                    {t("enableInSettings")}
                  </Text>
                </View>
              </View>
            </View>
            ) : null}
          </>
        }
        renderItem={renderItem}
      />
      {toast && (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            {
              backgroundColor: toast.error ? d.red : d.ink,
              opacity: toastAnim,
              transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
            },
          ]}
        >
          <Text style={[styles.toastText, { color: toast.error ? "#FFFFFF" : d.surface, textAlign: align }]}>{toast.msg}</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  swipeDelete: { width: 84, alignItems: "center", justifyContent: "center" },
  swipeDeleteText: { color: "#FFFFFF", ...textStyle("bodySmall", "semibold"), marginTop: 4 },
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  toastText: { ...textStyle("body", "medium") },
});
