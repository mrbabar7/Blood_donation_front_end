// Priority dock + bottom sheet on both Homes (UI/UX F, N-1; boards 04, 05, 10, 11).
// Shown while the user has an active new-engine request: with engine "v2", and also
// after the switch goes off, until those requests are finished.
// It sits in its own band above the tab bar (never over Home content), never opens
// by itself, and shows only what the server returns. Tapping a row opens the card.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Modal, PanResponder, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import AppText from "./AppText";
import AppButton from "./AppButton";
import Icon from "./Icon";
import LifecycleItemRow from "./LifecycleItemRow";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import type { TranslationKey } from "../i18n/translations";
import { apiError } from "../api/client";
import { fetchEngineState, newIdempotencyKey, requestsV2Api, type LcHomeSummary, type LcListItem } from "../api/requests";
import { dockContent, dockItems, swipeIndex } from "../utils/lifecycleListModel";
import { publishHome } from "../utils/lifecycleHomeStore";
import { lang } from "../utils/lifecycleTime";
import { showsV2 } from "../utils/requestEngine";
import SeekerCoachMarks from "./SeekerCoachMarks";
import { useAuth } from "../context/AuthContext";

const REFRESH_MS = 60 * 1000;

export default function LifecycleDock({ role }: { role: "seeker" | "donor" }) {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL, language } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const { width } = useWindowDimensions();
  const [summary, setSummary] = useState<LcHomeSummary | null>(null);
  const [open, setOpen] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const releaseKey = useRef<string | null>(null);
  const { user } = useAuth();
  const dockCoachRef = useRef<View>(null);
  // The dock step waits until the existing Seeker Home sequence has run, so two
  // guidance overlays never show at once.
  const [homeCoachDone, setHomeCoachDone] = useState(false);
  useEffect(() => {
    if (role !== "seeker" || !summary || homeCoachDone) return;
    AsyncStorage.getItem(`@blood-donation/coach/seeker-home/${user?.userId ?? "guest"}`)
      .then((v) => setHomeCoachDone(v === "1"))
      .catch(() => {});
  }, [role, summary, homeCoachDone, user?.userId]);

  // Users without new-engine requests only check the engine on focus, so they add no
  // background traffic.
  const isV2 = useRef(false);
  const load = useCallback(async () => {
    try {
      const state = await fetchEngineState();
      isV2.current = showsV2(state);
      if (!isV2.current) {
        setSummary(null);
        publishHome(role, null);
        return;
      }
      const res = await requestsV2Api.home(role);
      setSummary(res.data);
      // With the switch off the Home numbers stay the classic ones; the dock alone
      // keeps the existing new-engine requests in reach.
      publishHome(role, state.engine === "v2" ? res.data : null);
    } catch {
      /* keep the last answer; the next refresh retries */
    }
  }, [role]);

  useFocusEffect(
    useCallback(() => {
      load();
      const id = setInterval(() => {
        if (isV2.current) load();
      }, REFRESH_MS);
      return () => clearInterval(id);
    }, [load]),
  );

  // Sideways swipe steps through the "Needs you" items (F); dots show position.
  const [index, setIndex] = useState(0);
  const items = summary ? dockItems(summary) : [];
  const at = Math.min(index, Math.max(0, items.length - 1));
  const countRef = useRef(0);
  countRef.current = items.length;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_e, g) => setIndex((i) => swipeIndex(i, countRef.current, g.dx, isRTL)),
      }),
    [isRTL],
  );
  const dock = summary ? dockContent(summary, Date.now(), items[at] || null, tr, lang(language)) : null;
  if (!dock || !summary) return null;

  const row = isRTL ? "row-reverse" : "row";
  const narrow = width < 360;
  const releaseAll = () => {
    alert(tr("lc2ReleaseAll"), tr("lc2ReleaseAllBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: tr("lc2ReleaseAll"),
        style: "destructive",
        onPress: async () => {
          if (!releaseKey.current) releaseKey.current = newIdempotencyKey();
          setReleasing(true);
          try {
            await requestsV2Api.releaseAll(releaseKey.current);
            releaseKey.current = null;
          } catch (err: any) {
            if (err?.response?.status) releaseKey.current = null;
            alert(t("errorTitle"), apiError(err).message);
          } finally {
            setReleasing(false);
            load();
          }
        },
      },
    ]);
  };

  const section = (titleKey: string, items: LcListItem[], extra?: React.ReactNode) =>
    items.length ? (
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between" }}>
          <AppText variant="label" weight="semibold" style={{ color: d.text2 }}>
            {tr(titleKey)} · {items.length}
          </AppText>
          {extra}
        </View>
        {items.map((c) => (
          <LifecycleItemRow key={c.id} item={c} onOpen={() => setOpen(false)} />
        ))}
      </View>
    ) : null;

  const held = summary.groups.on_hold;
  const canReleaseAll = role === "donor" && held.some((c) => c.holdReasons.includes("donor_busy"));

  return (
    <>
      <View ref={dockCoachRef} collapsable={false}>
      <Pressable
        testID="lc-dock"
        accessibilityRole="button"
        accessibilityLabel={`${dock.activeCount} ${tr("lc2DockActive")}, ${dock.needsYouCount} ${tr("lc2DockNeedYou")}`}
        accessibilityHint={items.length > 1 ? tr("lc2DockSwipeHint") : undefined}
        onPress={() => setOpen(true)}
        {...pan.panHandlers}
        style={{ backgroundColor: "#122C28", marginHorizontal: 12, marginBottom: 8, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, flexDirection: row, alignItems: "center", gap: 10, maxWidth: 560, alignSelf: "center", width: "100%" }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="caption" weight="semibold" style={{ color: "#BFE8D2", letterSpacing: 0.5 }}>
            {dock.activeCount} {tr("lc2DockActive")} · {dock.needsYouCount} {tr("lc2DockNeedYou")}
          </AppText>
          {!narrow && (dock.action || dock.party) ? (
            <AppText variant="body" weight="semibold" style={{ color: "#fff" }} numberOfLines={1}>
              {[dock.action, dock.party].filter(Boolean).join(" · ")}
            </AppText>
          ) : null}
          {dock.countdown ? (
            <AppText variant="caption" style={{ color: dock.countdown.urgent ? "#FF8A9A" : "#D3DEDA" }}>
              {tr("lc2DockLeftBy").replace("{left}", dock.countdown.left).replace("{when}", dock.countdown.when)}
            </AppText>
          ) : null}
          {items.length > 1 ? (
            <View testID="lc-dock-dots" style={{ flexDirection: row, gap: 4, marginTop: 2 }}>
              {items.map((it, i) => (
                <View key={it.id} style={{ width: i === at ? 12 : 5, height: 5, borderRadius: 3, backgroundColor: i === at ? "#fff" : "rgba(255,255,255,0.4)" }} />
              ))}
            </View>
          ) : null}
        </View>
        {dock.needsYouCount ? (
          <View style={{ backgroundColor: d.red, borderRadius: 10, minWidth: 20, paddingHorizontal: 6, paddingVertical: 2, alignItems: "center" }}>
            <AppText variant="caption" weight="semibold" style={{ color: "#fff" }}>{dock.needsYouCount}</AppText>
          </View>
        ) : null}
        <Icon name="chevron-up" size={20} color="#fff" />
      </Pressable>
      </View>
      {/* Seeker Home step on the dock (J.1), only once a first request exists:
          the dock itself renders only while the seeker has an active card. */}
      {role === "seeker" ? (
        <SeekerCoachMarks
          active={homeCoachDone && dock.activeCount > 0}
          storageKey={`@blood-donation/coach/lc-dock/${user?.userId ?? "guest"}`}
          steps={[{ title: tr("lc2CoachDockTitle"), description: tr("lc2CoachDockBody"), targetRef: dockCoachRef }]}
        />
      ) : null}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable testID="lc-dock-scrim" style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setOpen(false)} />
        <View style={{ height: narrow ? "60%" : "85%", backgroundColor: d.canvasAlt, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr("lc2Close")} onPress={() => setOpen(false)} style={{ alignItems: "center", paddingVertical: 10 }}>
            <Icon name="chevron-down" size={22} tone="secondary" />
          </Pressable>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 16 }}>
            {summary.commitment ? section("lc2YourCommitment", [summary.commitment]) : null}
            {section("lc2GroupNeedsYou", summary.groups.needs_you)}
            {section("lc2GroupInProgress", summary.groups.in_progress)}
            {section(
              role === "donor" && summary.commitment ? "lc2GroupOnHoldCommitted" : "lc2GroupOnHold",
              held,
              canReleaseAll ? (
                <AppButton label={tr("lc2ReleaseAll")} variant="redOutline" height={34} isLoading={releasing} onPress={releaseAll} testID="lc-release-all" />
              ) : undefined,
            )}
            {canReleaseAll ? (
              <AppText variant="caption" style={{ color: d.muted }}>{tr("lc2ReleaseNote")}</AppText>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setOpen(false);
                router.push({ pathname: "/(tabs)/requests", params: { lcTab: "active", n: String(Date.now()) } } as any);
              }}
              style={{ alignItems: "center", paddingVertical: 12 }}
            >
              <AppText variant="label" weight="semibold" style={{ color: d.teal }}>{tr("lc2OpenAllInRequests")}</AppText>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
