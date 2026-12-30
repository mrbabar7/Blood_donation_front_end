import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { knownPosition } from "../../src/location/device";
import { Card, DetailHeader, LargeButton } from "../../src/components/DesignKit";
import { useDesign } from "../../src/theme/redesign";
import { seekerApi } from "../../src/api/seeker";
import { apiError } from "../../src/api/client";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import AppText from "../../src/components/AppText";
import Icon from "../../src/components/Icon";
import { FooterBar } from "../../src/components/StickyFooter";
import { SettingsFailed } from "../../src/components/SettingsKit";
import { useActionToast } from "../../src/components/ActionToast";
import { lang, pktClock, pktDate, pktKey } from "../../src/utils/lifecycleTime";
import { lifecycleCardState, lifecycleLine } from "../../src/utils/lifecycleListModel";
import { isStartMethod } from "../../src/utils/lifecycleStartMethod";
import { useLifecycleDiscovery } from "../../src/hooks/useLifecycleDiscovery";
import type { DonorRowData } from "../../src/components/DonorRow";
import {
  Appear,
  DonorHero,
  DonorHistory,
  DonorMilestones,
  DonorNote,
  donorPage,
  DonorProfileSkeleton,
  DonorRatings,
  DonorRest,
  type DonorReviews,
  DonorSection,
  DonorStats,
  Nothing,
} from "../../src/profile/DonorProfileParts";

type Donor = {
  _id: string;
  fullName: string;
  profilePicture?: string;
  bloodType: string;
  district: string;
  province: string;
  isAvailable: boolean;
  isOnline: boolean;
  livesSaved?: number;
  rating?: number;
  /** This seeker's request state with the donor (same as on the donor cards). */
  lifecycle?: DonorRowData["lifecycle"];
  // Seeker-view profile data (all real backend values; absent => not shown).
  distanceKm?: number | null;
  distanceBand?: string | null;
  availability?: {
    status: "resting" | "available" | "unavailable";
    isResting: boolean;
    lastDonationDate: string | null;
    nextAvailableDate: string | null;
    daysRemaining: number;
    intervalDays: number | null;
    progressPercent: number | null;
    serverNow: string;
    isSubscribed: boolean;
    /** The seeker's own alert (D-61). Older servers send only isSubscribed. */
    alert?: { state: "none" | "on" | "delivered" | "cancelled"; at: string | null };
    /** Live check: this donor can't take a new request now. Never says why. */
    alertOffered?: boolean;
  };
  verification?: { verified: boolean };
  stats?: {
    totalDonations: number;
    rank: { scope: string; city: string; position: number } | null;
  };
  reviews?: DonorReviews;
  achievements?: { key: string; threshold: number }[];
  timeline?: { date: string; recipientCity: string | null }[];
};

const DAY_MS = 86400000;

export default function DonorProfile() {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  // `method`, `city`: chosen in Guided Search, kept for the request
  const { id, method, city } = useLocalSearchParams<{ id: string; method?: string; city?: string }>();
  const discovery = useLifecycleDiscovery(isStartMethod(method) ? method : null, city);

  const [donor, setDonor] = useState<Donor | null>(null);
  // Why there is no donor to show: it no longer exists, or it could not be loaded
  const [problem, setProblem] = useState<"gone" | "failed" | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // "Notify me when available" (resting donors). `null` = use what the server said.
  const [subscribedOverride, setSubscribedOverride] = useState<boolean | null>(
    null,
  );
  const [cancelledAt, setCancelledAt] = useState<string | null>(null);
  const { toast, showToast } = useActionToast();
  const [notifyBusy, setNotifyBusy] = useState(false);
  // Countdown runs against the SERVER clock (offset captured on each load), so
  // a wrong device clock can't show a wrong "time remaining".
  const serverOffsetRef = useRef(0);
  const reloadedAtZeroRef = useRef(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    // Position is used only for the distance line. Never prompts: if location
    // permission isn't already granted the distance is simply not shown.
    const at = await knownPosition();
    const coords = at ? { userLat: at.latitude, userLng: at.longitude } : undefined;
    try {
      const res = await seekerApi.getDonorDetails(id, coords);
      const fresh: Donor = res.data.donor;
      const serverNow = fresh?.availability?.serverNow
        ? Date.parse(fresh.availability.serverNow)
        : NaN;
      serverOffsetRef.current = Number.isFinite(serverNow)
        ? serverNow - Date.now()
        : 0;
      setSubscribedOverride(null);
      setDonor(fresh);
      setProblem(null);
    } catch (err: any) {
      // A profile that is already on the page stays there when only the connection failed
      const gone = err?.response?.status === 404;
      if (gone) setDonor(null);
      setProblem(gone ? "gone" : "failed");
    }
  }, [id]);

  // On focus: a request sent, answered or ended elsewhere changes what this screen offers.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Tick the countdown once a minute, only while the donor is resting.
  const isResting = !!donor?.availability?.isResting;
  useEffect(() => {
    if (!isResting) return;
    reloadedAtZeroRef.current = false;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [isResting]);

  // When the countdown reaches zero, re-fetch once: the backend reconciles the
  // donor to "available" on read and the normal Request flow comes back.
  const nextAvailableIso =
    donor?.availability?.nextAvailableDate ?? null;
  useEffect(() => {
    if (!isResting || !nextAvailableIso || reloadedAtZeroRef.current) return;
    if (Date.parse(nextAvailableIso) - (nowMs + serverOffsetRef.current) <= 0) {
      reloadedAtZeroRef.current = true;
      load();
    }
  }, [nowMs, isResting, nextAvailableIso]);

  const toggleNotify = async () => {
    if (notifyBusy || !donor) return;
    const subscribed = subscribedOverride ?? !!donor.availability?.isSubscribed;
    setNotifyBusy(true);
    try {
      if (subscribed) {
        await seekerApi.cancelAvailabilityNotify(id);
        setSubscribedOverride(false);
        setCancelledAt(new Date().toISOString());
        showToast(t("notifyMeCancelled"));
      } else {
        await seekerApi.notifyWhenAvailable(id);
        setSubscribedOverride(true);
        setCancelledAt(null);
        showToast(
          t("notifyMeConfirmTemplate").replace(
            "{name}",
            (donor.fullName ?? "").split(" ")[0],
          ),
        );
      }
    } catch (err: any) {
      if (err?.response?.data?.code === "ALREADY_AVAILABLE") {
        alert(t("notifyMeWhenAvailable"), t("notifyAlreadyAvailable"));
        load();
      } else if (err?.response?.data?.code === "NOT_OFFERED") {
        alert(t("notifyMeFailedTitle"), t("availAlertNotOffered"));
        load();
      } else {
        alert(t("notifyMeFailedTitle"), apiError(err).message);
      }
    } finally {
      setNotifyBusy(false);
    }
  };

  const findSimilar = () => {
    if (!donor) return;
    router.push({
      pathname: "/guided-search",
      params: {
        preBlood: donor.bloodType,
        preProvince: donor.province,
        preCity: donor.district,
        ...(isStartMethod(method) ? { method } : {}),
      },
    });
  };

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/guided-search");
  const page = (content: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("donorProfileTitle")} onBack={goBack} />
      {content}
    </View>
  );

  if (!donor) {
    if (!problem) return page(<DonorProfileSkeleton />);
    return page(
      <View style={donorPage}>
        {problem === "gone" ? (
          <Nothing icon="person-outline">{t("donorNotFoundLabel")}</Nothing>
        ) : (
          <Card style={{ padding: 0 }}>
            <SettingsFailed testID="donor-failed" title={t("dpLoadFailed")} body={t("setLoadFailedBody")} onRetry={() => { setProblem(null); load(); }} />
          </Card>
        )}
      </View>,
    );
  }

  const align = isRTL ? ("right" as const) : ("left" as const);
  const first = (donor.fullName ?? "").trim().split(/\s+/)[0];
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(language === "ur" ? "ur-PK" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
  const clockMs = nowMs + serverOffsetRef.current;
  const avail = donor.availability;
  const resting = !!avail?.isResting;
  const subscribed = subscribedOverride ?? !!avail?.isSubscribed;
  // Opened from an old notification, or changed since the search: the donor can't take
  // a request now. The reason is never shown (it could reveal another seeker's
  // arrangement). Reasons on the seeker's own side (already requested) keep Send
  // request, whose refusal explains them.
  const notNow = !resting && (!donor.isAvailable || !!avail?.alertOffered);
  const requestState = lifecycleCardState(donor, clockMs);
  const open = requestState === "open";
  const blockedUntil = requestState === "blocked" ? Date.parse(donor.lifecycle!.rejectionBlockUntil!) : null;
  // The donor's workload; Seekability stands with the other numbers
  const workload = donor.lifecycle ? lifecycleLine({ ...donor.lifecycle, seekability: null }, (k) => t(k as any)) : "";
  const canAlert = !open && (resting || notNow) && (subscribed || resting || !!avail?.alertOffered);
  const cancelledOn =
    cancelledAt ?? (avail?.alert?.state === "cancelled" ? avail.alert.at : null);
  const rank = donor.stats?.rank;
  const seekability = donor.lifecycle?.seekability;

  const untilMs = avail?.nextAvailableDate ? Date.parse(avail.nextAvailableDate) : NaN;
  const lastMs = avail?.lastDonationDate ? Date.parse(avail.lastDonationDate) : NaN;
  const fromMs = Number.isFinite(lastMs) || !avail?.intervalDays ? lastMs : untilMs - avail.intervalDays * DAY_MS;

  const small = (text: string, testID?: string, urdu = isRTL) => (
    <AppText testID={testID} variant="label" weight="regular" style={{ color: d.text2, textAlign: align, paddingHorizontal: 4 }}>{urdu ? `\u200F${text}` : text}</AppText>
  );
  const similar = (main: boolean) => (
    <LargeButton
      label={t("findSimilarDonors")}
      variant={main ? "primary" : "outline"}
      onPress={findSimilar}
      icon={<Icon symbol="search" size={20} color={main ? d.btnInk : d.teal} />}
    />
  );

  // What can be done now, always in reach at the bottom
  const action = open ? (
    <LargeButton testID="donor-open-request" label={t("lc2OpenRequest")} onPress={() => discovery.onOpenCard(donor.lifecycle!.openCardId!)} />
  ) : canAlert ? (
    <LargeButton
      testID="donor-alert"
      label={t(subscribed ? "availCancelAlert" : "notifyMeWhenAvailable")}
      variant={subscribed ? "outline" : "primary"}
      onPress={toggleNotify}
      disabled={notifyBusy}
      icon={<Icon name={subscribed ? "notifications-off-outline" : "notifications-outline"} size={20} color={subscribed ? d.teal : d.btnInk} />}
    />
  ) : resting || notNow ? (
    similar(true)
  ) : (
    <View style={{ gap: 8 }}>
      {blockedUntil != null
        ? small(
            t(pktKey(blockedUntil) === pktKey(clockMs) ? "lc2RejectBlockLine" : "lc2RejectBlockLineTomorrow")
              .replace("{name}", first)
              .replace("{time}", pktClock(blockedUntil)),
            "donor-blocked-line",
          )
        : null}
      {/* Opened from a delivered alert: the alert itself sent nothing (UI/UX R) */}
      {avail?.alert?.state === "delivered" ? small(t("availNothingSent").replace("{name}", first), "avail-nothing-sent") : null}
      <LargeButton
        testID="donor-send"
        label={t("sendBloodRequestBtn")}
        disabled={blockedUntil != null}
        onPress={() => discovery.onSend(donor)}
        icon={<Icon name="water" size={20} color={blockedUntil != null ? d.btnOffInk : d.btnInk} />}
      />
    </View>
  );

  return page(
    <>
      {toast}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[donorPage, { flex: undefined }]}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={d.teal} colors={[d.teal]} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <Appear at={0}>
          <DonorHero
            name={donor.fullName}
            photo={donor.profilePicture}
            group={donor.bloodType}
            place={[donor.district, donor.province].filter(Boolean).join(", ")}
            distance={
              donor.distanceKm != null
                ? t("distanceAwayTemplate").replace("{d}", String(donor.distanceKm))
                : donor.distanceBand
                  ? t("distanceBandAwayTemplate").replace("{band}", donor.distanceBand)
                  : null
            }
            standing={resting ? "resting" : donor.isAvailable && (open || !notNow) ? "available" : "not_now"}
            online={donor.isOnline}
            verified={!!donor.verification?.verified}
            rank={rank ? t("rankInCityTemplate").replace("{n}", String(rank.position)).replace("{city}", rank.city) : null}
          />
        </Appear>
        <Appear at={1}>
          <DonorStats
            items={[
              { key: "donations", value: String(donor.stats?.totalDonations ?? donor.livesSaved ?? 0), label: t("donationsLabel") },
              ...(donor.reviews?.count && donor.reviews.average != null ? [{ key: "rating", value: donor.reviews.average.toFixed(1), label: t("dpRating"), star: true }] : []),
              ...(seekability != null ? [{ key: "seekability", value: `${seekability}%`, label: t("lc2SortSeekability") }] : []),
            ]}
          />
        </Appear>

        {workload || open || resting || notNow ? (
          <Appear at={2}>
            <View style={{ gap: 12 }}>
              {open ? <DonorNote icon="document-text-outline">{t("lc2OpenRequestLine").replace("{name}", first)}</DonorNote> : null}
              {!open && resting ? (
                <DonorRest first={first} group={donor.bloodType} last={avail?.lastDonationDate ?? null} next={avail?.nextAvailableDate ?? null} from={fromMs} until={untilMs} now={clockMs} percent={avail?.progressPercent} date={date} />
              ) : null}
              {!open && notNow ? <DonorNote testID="donor-not-now" icon="pause-circle-outline" tone="warn">{t("donorCantTakeRequests")}</DonorNote> : null}
              {canAlert && subscribed ? (
                <>
                  <DonorNote testID="avail-alert-on" icon="notifications" tone="ok">{t("availAlertOn")}</DonorNote>
                  {small(t("availAlertAppOnly"))}
                </>
              ) : canAlert && cancelledOn ? (
                small(t("availAlertCancelledOn").replace("{date}", pktDate(cancelledOn, lang(language))), "avail-alert-cancelled")
              ) : null}
              {workload ? small(workload, "donor-request-line", false) : null}
              {canAlert ? similar(false) : null}
            </View>
          </Appear>
        ) : null}

        {donor.achievements?.length ? (
          <Appear at={3}>
            <DonorSection title={t("profileAchievementsSection")}><DonorMilestones thresholds={donor.achievements.map((a) => a.threshold)} /></DonorSection>
          </Appear>
        ) : null}
        <Appear at={3}>
          <DonorSection title={t("profileRatingsSection")}><DonorRatings reviews={donor.reviews} date={date} /></DonorSection>
        </Appear>
        <Appear at={4}>
          <DonorSection title={t("profileHistorySection")}><DonorHistory entries={donor.timeline} date={date} /></DonorSection>
        </Appear>
      </ScrollView>
      <FooterBar>{action}</FooterBar>
    </>,
  );
}
