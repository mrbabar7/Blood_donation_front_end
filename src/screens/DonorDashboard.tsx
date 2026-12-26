import React, { useCallback, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Pressable,
} from "react-native";
import { useRouter } from "expo-router";
import { useFocusRefresh } from "../hooks/useFocusRefresh";
import Skeleton from "../components/Skeleton";
import RescueEmergency from "../components/RescueEmergency";
import CoachMarks from "../components/CoachMarks";
import { useCoachScroll } from "../hooks/useCoachScroll";
import DirectoryGrid from "../components/DirectoryGrid";
import {
  Card as DCard,
  HomeHeader,
  LargeButton,
  SectionLabel,
} from "../components/DesignKit";
import { useDesign } from "../theme/redesign";
import { donorApi } from "../api/donor";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";
import Icon from "../components/Icon";
import AppText from "../components/AppText";
import { HOME_GAP, HomeDivider, HomeGroup, HomeNotice, HomePanel, HomeRow, HomeTitle } from "../components/HomeKit";
import ModeSwitch from "../components/ModeSwitch";
import LifecycleAvailabilitySwitch from "../components/LifecycleAvailabilitySwitch";
import LifecycleDonorHome from "../components/LifecycleDonorHome";

type DonorProfile = {
  fullName: string;
  bloodType: string;
  isAvailable: boolean;
  availabilitySwitch?: boolean | null;
  lastDonationDate: string | null;
  nextAvailableDate: string | null;
  district?: string;
  province?: string;
  livesSaved?: number;
};

// Same shape as the welcome and status card, so nothing jumps when the real data
// replaces it. Says nothing about eligibility until the status request has resolved.
function StatusSkeleton({ rowDir }: { rowDir: "row" | "row-reverse" }) {
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: rowDir, alignItems: "center", gap: 14 }}>
        <Skeleton width={56} height={56} radius={16} />
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton width="60%" height={18} />
          <Skeleton width="40%" height={12} />
        </View>
      </View>
      <Skeleton width="100%" height={130} radius={18} />
    </View>
  );
}

// "Before you decide" accordion on the not-yet-registered screen (11b).
function Accordion({
  items,
  initialOpen,
}: {
  items: { q: string; a: string }[];
  initialOpen: number;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const [open, setOpen] = useState<number | null>(initialOpen);
  return (
    <DCard style={{ overflow: "hidden" }}>
      {items.map((it, i) => {
        const isOpen = open === i;
        return (
          <View
            key={it.q}
            style={
              i > 0
                ? { borderTopWidth: 1, borderTopColor: d.divider }
                : undefined
            }
          >
            <Pressable
              onPress={() => setOpen(isOpen ? null : i)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              style={[
                styles.accRow,
                { flexDirection: isRTL ? "row-reverse" : "row" },
              ]}
            >
              <Text
                style={[
                  styles.accQ,
                  { color: d.ink, textAlign: isRTL ? "right" : "left" },
                ]}
              >
                {it.q}
              </Text>
              <Icon
                symbol={isOpen ? "expandLess" : "expandMore"}
                size="medium"
                tone="secondary"
              />
            </Pressable>
            {isOpen && (
              <Text
                style={[
                  styles.accA,
                  { color: d.text2, textAlign: isRTL ? "right" : "left" },
                ]}
              >
                {it.a}
              </Text>
            )}
          </View>
        );
      })}
    </DCard>
  );
}

export default function DonorDashboard() {
  const statusCoachRef = useRef<View>(null);
  const switchCoachRef = useRef<View>(null);
  const tilesCoachRef = useRef<View>(null);
  const servicesCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const { t, isRTL, language } = useLanguage();
  const { user } = useAuth();
  const router = useRouter();

  const [registered, setRegistered] = useState<boolean | null>(null);
  // loading -> first status request in flight; error -> it failed and there is
  // nothing resolved to show; ready -> `registered` is a real, resolved answer.
  const [statusState, setStatusState] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [donor, setDonor] = useState<DonorProfile | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (
      { fresh }: { fresh: boolean } = { fresh: false },
    ): Promise<boolean> => {
      try {
        const statusRes = await donorApi.checkStatus({ fresh });
        setRegistered(statusRes.data.registered);
        setDonor(statusRes.data.donor ?? null);
        setStatusState("ready");
        return true;
      } catch (err: any) {
        // A failed request is NOT "not registered". Keep whatever was already
        // resolved (stale data beats a wrong conclusion); only when nothing has
        // resolved yet do we show an explicit error state with a retry.
        setStatusState((cur) => (cur === "ready" ? cur : "error"));
        return false;
      }
    },
    [],
  );

  // Loads never overlap (extra asks become one follow-up), regaining focus only
  // reloads when something could have changed (>10 s, a mutation, or a request
  // event since the last load), and pull-to-refresh / Retry always hit the network.
  const { refresh } = useFocusRefresh(load);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh(true);
    } finally {
      setRefreshing(false);
    }
  };

  const retryStatus = () => {
    setStatusState("loading");
    refresh(true);
  };

  const d = useDesign();
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const dateLocale = language === "ur" ? "ur-PK" : "en-GB";
  const shortDate = (iso: string) =>
    new Date(iso).toLocaleDateString(dateLocale, {
      day: "numeric",
      month: "short",
    });
  if (statusState === "ready" && registered === false) {
    const steps: { label: string; done: boolean }[] = [
      { label: t("dhStepAccount"), done: true },
      { label: t("dhStepBlood"), done: false },
      { label: t("dhStepLocation"), done: false },
    ];
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <HomeHeader showBell={false} compact />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          <DCard style={{ padding: 16 }}>
            <View style={{ flexDirection: rowDir, alignItems: "center" }}>
              <Icon symbol="badge" size="medium" color={d.amber} />
              <Text
                style={[
                  styles.incomplete,
                  { color: d.amber },
                  isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                ]}
              >
                {t("dhIncomplete").toUpperCase()}
              </Text>
            </View>
            <Text
              style={[styles.finishTitle, { color: d.ink, textAlign: align }]}
            >
              {t("dhFinishTitle")}
            </Text>
            <Text
              style={[styles.finishBody, { color: d.text2, textAlign: align }]}
            >
              {t("dhFinishBody")}
            </Text>
            <View style={{ marginTop: 14, marginBottom: 16 }}>
              {steps.map((st) => (
                <View
                  key={st.label}
                  style={{
                    flexDirection: rowDir,
                    alignItems: "center",
                    marginTop: 9,
                  }}
                >
                  {st.done ? (
                    <Icon symbol="checkCircle" size="medium" color={d.green} />
                  ) : (
                    <View style={[styles.stepCircle, { borderColor: d.dot }]} />
                  )}
                  <Text
                    style={[
                      styles.stepLabel,
                      { color: st.done ? d.text2 : d.ink },
                      isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                    ]}
                  >
                    {st.label}
                  </Text>
                </View>
              ))}
            </View>
            <LargeButton
              label={t("registerAsDonor")}
              onPress={() => router.push("/(tabs)/profile")}
              height={52}
            />
          </DCard>

          <SectionLabel style={{ marginTop: 22, marginBottom: 10 }}>
            {t("dhBeforeYouDecide")}
          </SectionLabel>
          <Accordion
            initialOpen={1}
            items={[
              { q: t("dhFaqSafeQ"), a: t("dhFaqSafeA") },
              { q: t("dhFaqEligibleQ"), a: t("dhFaqEligibleA") },
              { q: t("dhFaqNumberQ"), a: t("dhFaqNumberA") },
            ]}
          />
        </ScrollView>
      </View>
    );
  }

  const eligible = !!donor?.isAvailable;
  const lastDate = donor?.lastDonationDate
    ? shortDate(donor.lastDonationDate)
    : null;
  const clearedDate = donor?.nextAvailableDate
    ? shortDate(donor.nextAvailableDate)
    : null;
  const bandSub = eligible
    ? lastDate && clearedDate
      ? t("dhClearedSince")
          .replace("{last}", lastDate)
          .replace("{since}", clearedDate)
      : lastDate
        ? `${t("lastDonationOn")} ${lastDate}`
        : t("dhNoDonationYet")
    : clearedDate
      ? t("dhEligibleAgain").replace("{date}", clearedDate)
      : lastDate
        ? `${t("lastDonationOn")} ${lastDate}`
        : "";
  const place = donor?.district ?? donor?.province ?? "";
  const meta = [
    place,
    t("dhDonationsCount").replace("{n}", String(donor?.livesSaved ?? 0)),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <HomeHeader compact />
      <ModeSwitch style={{ marginHorizontal: 16, marginTop: 4, marginBottom: 8 }} />
      <ScrollView
        {...coachScroll.props}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 32, gap: HOME_GAP }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Who I am, whether I can donate, and whether I take new requests */}
        <View ref={statusCoachRef} collapsable={false}>
          {statusState === "loading" ? (
            <StatusSkeleton rowDir={rowDir} />
          ) : statusState === "error" ? (
            <HomeNotice
              testID="donor-home-error"
              icon={{ name: "cloud-offline-outline" }}
              title={t("homeLoadErrorTitle")}
              body={t("donorsLoadErrorBody")}
              actions={[{ label: t("retryLabel"), onPress: retryStatus }]}
            />
          ) : (
            <View style={{ gap: 16 }}>
              <View style={{ flexDirection: rowDir, alignItems: "center", gap: 14 }}>
                <HomeGroup group={donor?.bloodType ?? "—"} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="h2" weight="bold" numberOfLines={1} accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>
                    {t("homeHello").replace("{name}", (user?.name ?? donor?.fullName ?? t("donorFallbackName")).split(" ")[0])}
                  </AppText>
                  <AppText variant="bodySmall" numberOfLines={1} style={{ color: d.text2, textAlign: align }}>{meta}</AppText>
                </View>
              </View>
              <HomePanel testID="donor-home-status">
                <HomeRow
                  icon={{ symbol: eligible ? "checkCircle" : "schedule" }}
                  bg={eligible ? d.okBg : d.warnBg}
                  fg={eligible ? d.okIcon : d.warnIcon}
                  title={eligible ? t("eligibleToDonate") : t("notEligibleYet")}
                  line={bandSub || undefined}
                />
                <HomeDivider />
                {/* Available for new requests (board 10) */}
                <View ref={switchCoachRef} collapsable={false}>
                  <LifecycleAvailabilitySwitch donor={donor} onChanged={retryStatus} />
                </View>
              </HomePanel>
            </View>
          )}
        </View>

        {/* Commitment, the four numbers, what needs a reply, what waits on the seeker (E) */}
        <View ref={tilesCoachRef} collapsable={false}>
          <LifecycleDonorHome />
        </View>

        <View>
          <HomeTitle title={t("homeShortcuts")} />
          <HomePanel>
            <HomeRow icon={{ symbol: "badge" }} title={t("donorCardShort")} line={t("homeCardLine")} onPress={() => router.push("/donor-card")} />
            <HomeDivider />
            <HomeRow icon={{ name: "star-outline" }} bg={d.amberTint} fg={d.amber} title={t("ourHeroes")} line={t("heroesSubtitle")} onPress={() => router.push("/heroes")} />
          </HomePanel>
        </View>

        <View>
          <View ref={servicesCoachRef} collapsable={false}>
            <DirectoryGrid />
          </View>
          <RescueEmergency />
        </View>
      </ScrollView>
      <CoachMarks
        active={statusState === "ready"}
        screen="donor-home"
        scroller={coachScroll.scroller}
        steps={[
          { title: t("coachDonorStatusTitle"), description: t("coachDonorStatusBody"), target: statusCoachRef },
          { title: t("coachDonorSwitchTitle"), description: t("coachDonorSwitchBody"), target: switchCoachRef },
          { title: t("coachDonorTilesTitle"), description: t("coachDonorTilesBody"), target: tilesCoachRef },
          { title: t("coachHomeDirectoriesTitle"), description: t("coachHomeDirectoriesBody"), target: servicesCoachRef },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  incomplete: {
    ...textStyle("bodySmall", "semibold", "mono"),
  },
  finishTitle: {
    ...textStyle("h2"),
    marginTop: 14,
  },
  finishBody: {
    ...textStyle("bodyLarge", "regular"),
    marginTop: 10,
  },
  stepCircle: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5 },
  stepLabel: { ...textStyle("body") },

  accRow: {
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  accQ: { flex: 1, ...textStyle("button") },
  accA: {
    ...textStyle("body"),
    paddingHorizontal: 14,
    paddingBottom: 16,
    marginTop: -4,
  },
});
