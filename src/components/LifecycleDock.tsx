// Request status on both Homes (UI/UX F, N-1; boards 04, 05, 10, 11), shown while the user
// has an active request. Closed it is one compact bar: what is most urgent, with whom, and
// how long is left. A tap opens the sheet with every active request and its actions.
// The bar has its own band above the tab bar, clear of its raised button, so it never
// covers Home content. It never opens by itself and shows only what the server returns.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, PanResponder, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import AppText from "./AppText";
import FadeUp from "./FadeUp";
import LifecycleButton from "./LifecycleButton";
import Icon from "./Icon";
import LifecycleItemRow from "./LifecycleItemRow";
import { useDesign } from "../theme/redesign";
import { cardDepth } from "../theme/depth";
import { useLanguage } from "../context/LanguageContext";
import { AlertProvider } from "../context/AlertContext";
import type { TranslationKey } from "../i18n/translations";
import { requestsV2Api, type LcHomeSummary, type LcListItem } from "../api/requests";
import { presentCard, type LcCardState } from "../utils/lifecyclePresentation";
import { dockContent, isCampaignItem, dockItems, swipeIndex } from "../utils/lifecycleListModel";
import { offerHomeLoader, publishHome, publishHomeFailed } from "../utils/lifecycleHomeStore";
import { lang } from "../utils/lifecycleTime";
import CoachMarks from "./CoachMarks";
import { dockCoachTarget } from "./coachTargets";
import { isGuided, onGuided } from "../utils/coachProgress";
import { useReleaseAll } from "../hooks/useReleaseAll";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { useRequestUpdates } from "../hooks/useRequestUpdates";

const REFRESH_MS = 60 * 1000;
const DOTS = 4;

export default function LifecycleDock({ role }: { role: "seeker" | "donor" }) {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL, language } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const { width } = useWindowDimensions();
  const [summary, setSummary] = useState<LcHomeSummary | null>(null);
  const [open, setOpen] = useState(false);
  // Its step belongs to the Seeker Home guidance (J.1). When that ran before the first
  // request existed, the step is shown on its own once the bar appears.
  const [homeGuided, setHomeGuided] = useState(false);
  useEffect(() => {
    if (role !== "seeker") return;
    const check = () => void isGuided("seeker-home").then(setHomeGuided);
    check();
    return onGuided(check);
  }, [role]);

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
  // The sheet closes when its top is dragged down and opens fully when dragged up (F)
  const [tall, setTall] = useState(false);
  const still = useReduceMotion();
  const sheetPan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > 60) setOpen(false);
          else if (g.dy < -30) setTall(true);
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
  const urgent = !!dock.countdown?.urgent;
  // A button name alone ("Accept") doesn't say whose turn it is; a campaign's line does
  const title = dock.action && dockLook ? tr("lc2DockYourMove").replace("{action}", dock.action) : dock.action;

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
      {/* 16 on both sides like the cards above it; 20 below keeps clear of the raised tab */}
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20, alignItems: "center" }}>
        <View ref={role === "seeker" ? dockCoachTarget : undefined} collapsable={false} style={{ width: "100%", maxWidth: 520 }}>
          <FadeUp>
            <Pressable
              testID="lc-dock"
              accessibilityRole="button"
              accessibilityLabel={[`${dock.activeCount} ${tr("lc2DockActive")}`, `${dock.needsYouCount} ${tr("lc2DockNeedYou")}`, dock.action, dock.party, dock.countdown?.left].filter(Boolean).join(", ")}
              accessibilityHint={items.length > 1 ? tr("lc2DockSwipeHint") : undefined}
              accessibilityState={{ expanded: open }}
              onPress={() => {
                setTall(false);
                setOpen(true);
              }}
              {...pan.panHandlers}
              style={({ pressed }) => [
                cardDepth(d.dark, 2),
                { minHeight: 56, flexDirection: row, alignItems: "center", gap: 10, backgroundColor: d.surface, borderWidth: 1, borderColor: urgent ? d.red + "66" : d.border, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 8, opacity: pressed ? 0.9 : 1 },
              ]}
            >
              <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: dockLook ? dockLook.tint : d.tealTint, alignItems: "center", justifyContent: "center" }}>
                {dockLook ? <Icon symbol={dockLook.icon} size={19} color={dockLook.text} /> : <Icon name="layers-outline" size={19} color={d.teal} />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText testID="lc-dock-title" variant="label" weight="bold" numberOfLines={1} style={{ color: d.ink, textAlign: isRTL ? "right" : "left" }}>
                  {title ?? (dock.activeCount === 1 ? tr("lc2DockOneActive") : tr("lc2DockNActive").replace("{n}", String(dock.activeCount)))}
                </AppText>
                {/* Separate texts: a Latin name and an Urdu time in one line would swap places */}
                <View testID="lc-dock-line" style={{ flexDirection: row, alignItems: "center", gap: 5 }}>
                  {!narrow && dock.party ? <AppText variant="caption" numberOfLines={1} style={{ color: d.text2, flexShrink: 1 }}>{dock.party}</AppText> : null}
                  {!narrow && dock.party && dock.countdown ? <AppText variant="caption" style={{ color: d.muted }}>·</AppText> : null}
                  {dock.countdown ? (
                    <AppText variant="caption" numberOfLines={1} weight={urgent ? "bold" : "regular"} style={{ color: urgent ? d.red : d.text2, flexShrink: narrow ? 1 : 0 }}>{tr("lc2DockLeft").replace("{left}", dock.countdown.left)}</AppText>
                  ) : null}
                </View>
              </View>
              {items.length > 1 ? (
                <View testID="lc-dock-dots" style={{ flexDirection: row, gap: 3 }}>
                  {items.slice(0, DOTS).map((it, i) => (
                    <View key={it.id} style={{ width: i === Math.min(at, DOTS - 1) ? 10 : 5, height: 5, borderRadius: 3, backgroundColor: i === Math.min(at, DOTS - 1) ? d.teal : d.dot }} />
                  ))}
                </View>
              ) : null}
              {dock.needsYouCount ? (
                <View style={{ backgroundColor: d.red, borderRadius: 11, minWidth: 22, height: 22, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" }}>
                  <AppText variant="caption" weight="bold" maxFontSizeMultiplier={1.2} style={{ color: "#FFFFFF" }}>{String(dock.needsYouCount)}</AppText>
                </View>
              ) : null}
              <Icon name="chevron-up" size={18} color={d.muted} />
            </Pressable>
          </FadeUp>
        </View>
      </View>
      {/* Seeker Home step on the dock (J.1), only once a first request exists:
          the dock itself renders only while the seeker has an active card. */}
      {role === "seeker" ? (
        <CoachMarks
          active={homeGuided && dock.activeCount > 0 && !open}
          screen="lc-dock"
          steps={[{ title: tr("lc2CoachDockTitle"), description: tr("lc2CoachDockBody"), target: dockCoachTarget, fixed: true }]}
        />
      ) : null}

      <Modal visible={open} transparent animationType={still ? "none" : "slide"} onRequestClose={() => setOpen(false)}>
        {/* Its own alerts, so a confirmation opens above the sheet and not behind it */}
        <AlertProvider>
          <Pressable testID="lc-dock-scrim" style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setOpen(false)} />
          <View style={{ height: narrow && !tall ? "60%" : "85%", backgroundColor: d.canvasAlt, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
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
  const { ask, busy } = useReleaseAll(onDone);
  return <LifecycleButton label={t("lc2ReleaseAll")} kind="ending" busy={busy} onPress={ask} testID="lc-release-all" />;
}
