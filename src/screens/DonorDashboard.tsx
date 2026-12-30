import React, { useCallback, useEffect, useRef, useState } from "react";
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
import FadeUp from "../components/FadeUp";
import AppButton from "../components/AppButton";
import { useDesign } from "../theme/redesign";
import { donorApi } from "../api/donor";
import { useRegions } from "../hooks/useRegions";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";
import Icon from "../components/Icon";
import AppText from "../components/AppText";
import { HOME_GAP, HOME_PAGE, HomeDivider, HomeIcon, HomeNotice, HomePanel, HomeRow, HomeTitle } from "../components/HomeKit";
import AppHeader from "../components/AppHeader";
import WelcomeCard from "../components/WelcomeCard";
import LifecycleAvailabilitySwitch from "../components/LifecycleAvailabilitySwitch";
import LifecycleDonorHome from "../components/LifecycleDonorHome";
import { donorStanding } from "../profile/donorDetails";
import { reloadHome, useLifecycleHome, useLifecycleHomeFailed } from "../utils/lifecycleHomeStore";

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

// Same shape as the status card, so nothing jumps when the real data replaces it. Says
// nothing about eligibility until the status request has resolved.
function StatusSkeleton({ rowDir }: { rowDir: "row" | "row-reverse" }) {
  return (
    <HomePanel style={{ padding: 16, gap: 16 }}>
      <View style={{ flexDirection: rowDir, alignItems: "center", gap: 12 }}>
        <Skeleton width={44} height={44} radius={14} />
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton width="60%" height={14} />
          <Skeleton width="80%" height={12} />
        </View>
      </View>
      <View style={{ flexDirection: rowDir, alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton width="65%" height={14} />
          <Skeleton width="85%" height={12} />
        </View>
        <Skeleton width={52} height={28} radius={14} />
      </View>
    </HomePanel>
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
    <HomePanel style={{ overflow: "hidden" }}>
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
    </HomePanel>
  );
}

export default function DonorDashboard() {
  const statusCoachRef = useRef<View>(null);
  const switchCoachRef = useRef<View>(null);
  const tilesCoachRef = useRef<View>(null);
  const servicesCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const { t, isRTL, language } = useLanguage();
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
  const failed = useLifecycleHomeFailed("donor");

  // A donation completed while this page is open also changes the donor's own record
  const summary = useLifecycleHome("donor");
  const donations = summary ? `${summary.tiles?.completed ?? 0}|${summary.eligibility?.lastDonationDate ?? ""}` : null;
  const seenDonations = useRef(donations);
  useEffect(() => {
    if (donations === null || seenDonations.current === donations) return;
    const first = seenDonations.current === null;
    seenDonations.current = donations;
    if (!first) void refresh(true);
  }, [donations, refresh]);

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
    if (failed) reloadHome();
  };

  const d = useDesign();
  const { cityLabel, provinceLabel } = useRegions();
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const dateLocale = language === "ur" ? "ur-PK" : "en-GB";
  const shortDate = (iso: string) =>
    new Date(iso).toLocaleDateString(dateLocale, {
      day: "numeric",
      month: "short",
    });
  if (statusState === "ready" && registered === false)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvas }}>
        <AppHeader />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[HOME_PAGE, { gap: HOME_GAP }]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          <WelcomeCard line={t("homeDonorUnfinished")} />
          <HomePanel testID="donor-home-register" style={{ padding: 16 }}>
            <HomeIcon icon={{ line: "drop" }} bg={d.redTint} fg={d.red} size={52} />
            <AppText variant="h3" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align, marginTop: 14 }}>{t("dhFinishTitle")}</AppText>
            <AppText variant="body" style={{ color: d.text2, textAlign: align, marginTop: 6, marginBottom: 16 }}>{t("dhFinishBody")}</AppText>
            <AppButton label={t("registerAsDonor")} onPress={() => router.push("/(tabs)/profile?register=1")} />
          </HomePanel>
          <View>
            <HomeTitle title={t("dhBeforeYouDecide")} />
            <Accordion
              initialOpen={1}
              items={[
                { q: t("dhFaqSafeQ"), a: t("dhFaqSafeA") },
                { q: t("dhFaqEligibleQ"), a: t("dhFaqEligibleA") },
                { q: t("dhFaqNumberQ"), a: t("dhFaqNumberA") },
              ]}
            />
          </View>
        </ScrollView>
      </View>
    );

  // Turning off "Available for new requests" is the donor's choice; it doesn't make them ineligible
  const eligible = !donor || donorStanding(donor) !== "resting";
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
  const place = donor?.district ? cityLabel(donor.province ?? "", donor.district) : donor?.province ? provinceLabel(donor.province) : "";
  const meta = [
    place,
    donor?.livesSaved === 1 ? t("dhOneDonation") : t("dhDonationsCount").replace("{n}", String(donor?.livesSaved ?? 0)),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <AppHeader />
      <ScrollView
        {...coachScroll.props}
        style={{ flex: 1 }}
        contentContainerStyle={[HOME_PAGE, { gap: HOME_GAP }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <WelcomeCard line={statusState === "loading" ? null : statusState === "error" ? "" : meta} bloodGroup={donor?.bloodType} name={donor?.fullName} />

        <FadeUp duration={320} style={{ gap: HOME_GAP }}>
        {/* Whether I can donate, and whether I take new requests */}
        <View ref={statusCoachRef} collapsable={false}>
          {statusState === "loading" ? (
            <StatusSkeleton rowDir={rowDir} />
          ) : statusState === "error" ? (
            <HomeNotice
              testID="donor-home-error"
              tone="warn"
              icon={{ line: "offline" }}
              title={t("homeLoadErrorTitle")}
              body={t("donorsLoadErrorBody")}
              actions={[{ label: t("retryLabel"), onPress: retryStatus }]}
            />
          ) : (
            <HomePanel testID="donor-home-status">
              <HomeRow
                icon={{ line: eligible ? "done" : "clock" }}
                bg={eligible ? d.okBg : d.warnBg}
                fg={eligible ? d.okIcon : d.warnIcon}
                title={eligible ? t("eligibleToDonate") : t("notEligibleYet")}
                line={bandSub || undefined}
              />
              <HomeDivider />
              {/* Available for new requests (board 10) */}
              <View ref={switchCoachRef} collapsable={false}>
                <LifecycleAvailabilitySwitch donor={donor} onChanged={() => void refresh(true)} />
              </View>
            </HomePanel>
          )}
        </View>

        {/* Commitment, the four numbers, what needs a reply, what waits on the seeker (E) */}
        <View ref={tilesCoachRef} collapsable={false}>
          <LifecycleDonorHome quietError={statusState === "error"} />
        </View>

        <View>
          <HomeTitle title={t("homeShortcuts")} />
          <HomePanel style={{ paddingVertical: 4 }}>
            <HomeRow icon={{ line: "card" }} title={t("donorCardShort")} line={t("homeCardLine")} onPress={() => router.push("/donor-card")} />
            <HomeDivider />
            <HomeRow icon={{ line: "star" }} bg={d.warnBg} fg={d.warnText} title={t("ourHeroes")} line={t("heroesSubtitle")} onPress={() => router.push("/heroes")} />
          </HomePanel>
        </View>

        <View ref={servicesCoachRef} collapsable={false}>
          <DirectoryGrid />
        </View>
        <RescueEmergency />
        </FadeUp>
      </ScrollView>
      <CoachMarks
        active={statusState === "ready"}
        screen="donor-home"
        scroller={coachScroll.scroller}
        steps={[
          { id: "status", title: t("coachDonorStatusTitle"), description: t("coachDonorStatusBody"), target: statusCoachRef },
          { id: "switch", title: t("coachDonorSwitchTitle"), description: t("coachDonorSwitchBody"), target: switchCoachRef },
          { id: "requests", title: t("coachDonorTilesTitle"), description: t("coachDonorTilesBody"), target: tilesCoachRef, when: !!summary?.tiles },
          { id: "services", title: t("coachHomeDirectoriesTitle"), description: t("coachHomeDirectoriesBody"), target: servicesCoachRef },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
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
