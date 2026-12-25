// Priority dock + bottom sheet on both Homes (UI/UX F, N-1; boards 04, 05, 10, 11).
// Shown while the user has an active request.
// It sits in its own band above the tab bar (never over Home content), never opens
// by itself, and shows only what the server returns. Tapping a row opens the card.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Modal, PanResponder, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import AppText from "./AppText";
import LifecycleButton from "./LifecycleButton";
import Icon from "./Icon";
import LifecycleItemRow from "./LifecycleItemRow";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { AlertProvider, useAlert } from "../context/AlertContext";
import type { TranslationKey } from "../i18n/translations";
import { apiError } from "../api/client";
import { newIdempotencyKey, requestsV2Api, type LcHomeSummary, type LcListItem } from "../api/requests";
import { presentCard, type LcCardState } from "../utils/lifecyclePresentation";
import { dockContent, isCampaignItem, dockItems, swipeIndex } from "../utils/lifecycleListModel";
import { offerHomeLoader, publishHome, publishHomeFailed } from "../utils/lifecycleHomeStore";
import { lang } from "../utils/lifecycleTime";
import SeekerCoachMarks from "./SeekerCoachMarks";
import { useAuth } from "../context/AuthContext";
import { useRequestUpdates } from "../hooks/useRequestUpdates";

const REFRESH_MS = 60 * 1000;

export default function LifecycleDock({ role }: { role: "seeker" | "donor" }) {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL, language } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const { width } = useWindowDimensions();
  const [summary, setSummary] = useState<LcHomeSummary | null>(null);
  const [open, setOpen] = useState(false);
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

  const load = useCallback(async () => {
    try {
      const res = await requestsV2Api.home(role);
      setSummary(res.data);
      publishHome(role, res.data);
    } catch {
      // The last answer stays on screen; the next refresh retries
      publishHomeFailed(role);
    }
  }, [role]);

  useFocusEffect(
    useCallback(() => {
      load();
      const id = setInterval(load, REFRESH_MS);
      return () => clearInterval(id);
    }, [load]),
  );

  useRequestUpdates(load);
  useEffect(() => offerHomeLoader(load), [load]);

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
  // The sheet closes when its top is dragged down (F)
  const sheetPan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 8 && g.dy > Math.abs(g.dx),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > 60) setOpen(false);
        },
      }),
    [],
  );
  const dock = summary ? dockContent(summary, Date.now(), items[at] || null, tr, lang(language)) : null;
  if (!dock || !summary) return null;

  const shown = items[at] || summary.top;
  const dockLook = shown && !isCampaignItem(shown) ? presentCard(shown as LcCardState) : null;
  const row = isRTL ? "row-reverse" : "row";
  const narrow = width < 360;

  const section = (titleKey: string, items: LcListItem[], extra?: React.ReactNode, live?: "full" | "compact") =>
    items.length ? (
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between" }}>
          <AppText variant="label" weight="semibold" style={{ color: d.text2 }}>
            {tr(titleKey)} · {items.length}
          </AppText>
          {extra}
        </View>
        {items.map((c) => (
          <LifecycleItemRow key={c.id} item={c} live={live} onLeave={() => setOpen(false)} onCard={load} onReload={load} />
        ))}
      </View>
    ) : null;

  const held = summary.groups.on_hold;
  // The donor answers in the sheet (board 11); the seeker opens the card (board 05)
  const donorLive = role === "donor" ? "compact" : undefined;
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
        style={{ backgroundColor: "#0F3B32", marginHorizontal: 12, marginBottom: 8, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, flexDirection: row, alignItems: "center", gap: 10, maxWidth: 560, alignSelf: "center", width: "100%" }}
      >
        {dockLook ? (
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: dockLook.text, alignItems: "center", justifyContent: "center" }}>
            <Icon symbol={dockLook.icon} size={20} color="#fff" />
          </View>
        ) : null}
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
        {/* Its own alerts, so a confirmation opens above the sheet and not behind it */}
        <AlertProvider>
          <Pressable testID="lc-dock-scrim" style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setOpen(false)} />
          <View style={{ height: narrow ? "60%" : "85%", backgroundColor: d.canvasAlt, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
            <View {...sheetPan.panHandlers}>
              <View style={{ alignSelf: "center", width: 44, height: 5, borderRadius: 3, backgroundColor: d.dot, marginTop: 10 }} />
              <View style={{ flexDirection: row, alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="h3" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: isRTL ? "right" : "left" }}>{tr("lc2YourActiveRequests")}</AppText>
                  <AppText variant="caption" style={{ color: d.muted, textAlign: isRTL ? "right" : "left" }}>
                    {tr("lc2ActiveNeedYou").replace("{n}", String(summary.activeCount)).replace("{m}", String(summary.needsYouCount))}
                  </AppText>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={tr("lc2Close")} onPress={() => setOpen(false)} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: d.border, backgroundColor: d.surface, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="chevron-down" size={20} color={d.ink} />
                </Pressable>
              </View>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 16 }}>
              {summary.commitment ? section("lc2YourCommitment", [summary.commitment], undefined, "full") : null}
              {section("lc2GroupNeedsYou", summary.groups.needs_you, undefined, donorLive)}
              {section("lc2GroupInProgress", summary.groups.in_progress, undefined, donorLive)}
              {section(
                role === "donor" && summary.commitment ? "lc2GroupOnHoldCommitted" : "lc2GroupOnHold",
                held,
                canReleaseAll ? (
                  <ReleaseAll onDone={load} />
                ) : undefined,
                donorLive,
              )}
              {canReleaseAll ? (
                <AppText variant="caption" style={{ color: d.muted }}>{tr("lc2ReleaseNote")}</AppText>
              ) : null}
              <LifecycleButton
                label={tr("lc2OpenAllInRequests")}
                onPress={() => {
                  setOpen(false);
                  router.push({ pathname: "/(tabs)/requests", params: { lcTab: "active", n: String(Date.now()) } } as any);
                }}
              />
            </ScrollView>
          </View>
        </AlertProvider>
      </Modal>
    </>
  );
}

/** "Release All" of the held cards, confirmed first. */
function ReleaseAll({ onDone }: { onDone: () => void }) {
  const { t } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const [releasing, setReleasing] = useState(false);
  const releaseKey = useRef<string | null>(null);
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
            onDone();
          }
        },
      },
    ]);
  };
  return <LifecycleButton label={tr("lc2ReleaseAll")} kind="ending" busy={releasing} onPress={releaseAll} testID="lc-release-all" />;
}
