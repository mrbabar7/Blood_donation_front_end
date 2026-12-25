import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import * as Location from "expo-location";
import {
  Avatar,
  BloodTag,
  Card as DCard,
  DetailHeader,
  LargeButton,
  SectionLabel,
  StatusPill,
} from "../../src/components/DesignKit";
import { useDesign } from "../../src/theme/redesign";
import { F } from "../../src/theme/fonts";
import KeyboardFormView from "../../src/components/KeyboardFormView";
import { seekerApi } from "../../src/api/seeker";
import { apiError } from "../../src/api/client";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import ScreenLoader from "../../src/components/ScreenLoader";
import { textStyle, textScale } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";
import AvailabilitySummary from "../../src/components/AvailabilitySummary";
import { useActionToast } from "../../src/components/ActionToast";
import { lang, pktClock, pktDate, pktKey } from "../../src/utils/lifecycleTime";
import { lifecycleCardState, lifecycleLine } from "../../src/utils/lifecycleListModel";
import { useLifecycleDiscovery } from "../../src/hooks/useLifecycleDiscovery";
import type { DonorRowData } from "../../src/components/DonorRow";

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
  mobileNumber: string | null;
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
  reviews?: {
    average: number | null;
    count: number;
    breakdown: Record<string, number>;
    recent: {
      rating: number;
      date: string | null;
      reviewerCity: string | null;
    }[];
  };
  achievements?: { key: string; threshold: number }[];
  timeline?: { date: string; recipientCity: string | null }[];
};

const DAY_MS = 86400000;

export default function DonorProfile() {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const discovery = useLifecycleDiscovery();

  const [donor, setDonor] = useState<Donor | null>(null);
  const [loading, setLoading] = useState(true);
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
    let coords: { userLat: number; userLng: number } | undefined;
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.granted) {
        const last = await Location.getLastKnownPositionAsync();
        if (last)
          coords = {
            userLat: last.coords.latitude,
            userLng: last.coords.longitude,
          };
      }
    } catch {
      // distance is optional
    }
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
    } catch {
      // falls through to the existing "donor not found" state
    } finally {
      setLoading(false);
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
      },
    });
  };

  if (loading) return <ScreenLoader />;

  const align = isRTL ? ("right" as const) : ("left" as const);
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/guided-search");

  if (!donor) {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("donorProfileTitle")} onBack={goBack} />
        <View style={{ padding: 16 }}>
          <DCard style={{ padding: 16 }}>
            <Text
              style={{ ...textStyle("body"), color: d.text2, textAlign: align }}
            >
              {t("donorNotFoundLabel")}
            </Text>
          </DCard>
        </View>
      </View>
    );
  }

  const onlineText = (
    donor.isOnline ? t("onlineNowLabel") : t("offlineLabel")
  ).replace(/^●\s*/, "");
  const dateLocale = language === "ur" ? "ur-PK" : "en-GB";
  const fmtDate = (iso: string | null | undefined) =>
    iso
      ? new Date(iso).toLocaleDateString(dateLocale, {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "—";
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
  const blockedUntil = requestState === "blocked" ? Date.parse(donor.lifecycle!.rejectionBlockUntil!) : null;
  const requestLine = donor.lifecycle ? lifecycleLine(donor.lifecycle, (k) => t(k as any)) : "";
  const canAlert = subscribed || resting || !!avail?.alertOffered;
  const cancelledOn =
    cancelledAt ?? (avail?.alert?.state === "cancelled" ? avail.alert.at : null);
  const alertControls = canAlert ? (
    <>
      {subscribed ? (
        <View
          testID="avail-alert-on"
          style={{
            flexDirection: rowDir,
            alignItems: "center",
            alignSelf: isRTL ? "flex-end" : "flex-start",
            gap: 6,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: d.okBorder,
            backgroundColor: d.okBg,
            paddingHorizontal: 12,
            paddingVertical: 6,
            marginBottom: 10,
          }}
        >
          <Icon name="notifications" size="small" color={d.okIcon} />
          <Text style={{ ...textStyle("label", "semibold"), color: d.okText }}>
            {t("availAlertOn")}
          </Text>
        </View>
      ) : null}
      {subscribed ? (
        <Text style={{ ...textStyle("label", "regular"), color: d.text2, textAlign: align, marginBottom: 10 }}>{t("availAlertAppOnly")}</Text>
      ) : cancelledOn ? (
        <Text
          testID="avail-alert-cancelled"
          style={{
            ...textStyle("label", "regular"),
            color: d.text2,
            textAlign: align,
            marginBottom: 10,
          }}
        >
          {t("availAlertCancelledOn").replace(
            "{date}",
            pktDate(cancelledOn, lang(language)),
          )}
        </Text>
      ) : null}
      <LargeButton
        label={
          subscribed ? t("availCancelAlert") : t("notifyMeWhenAvailable")
        }
        variant={subscribed ? "outline" : "primary"}
        onPress={toggleNotify}
        disabled={notifyBusy}
        icon={
          <Icon
            name={
              subscribed ? "notifications-off-outline" : "notifications-outline"
            }
            size="medium"
            color={subscribed ? d.teal : "#FFFFFF"}
          />
        }
      />
    </>
  ) : null;
  const totalDonations = donor.stats?.totalDonations ?? donor.livesSaved ?? 0;
  const rank = donor.stats?.rank;
  const distanceText =
    donor.distanceKm != null
      ? t("distanceAwayTemplate").replace("{d}", String(donor.distanceKm))
      : donor.distanceBand
        ? t("distanceBandAwayTemplate").replace("{band}", donor.distanceBand)
        : null;

  // Countdown + progress, from the real stored window (last -> next donation date).
  const nextMs = avail?.nextAvailableDate
    ? Date.parse(avail.nextAvailableDate)
    : NaN;
  const remainingMs = Number.isFinite(nextMs)
    ? Math.max(0, nextMs - clockMs)
    : 0;
  const cdD = Math.floor(remainingMs / DAY_MS);
  const cdH = Math.floor((remainingMs % DAY_MS) / 3600000);
  const cdM = Math.floor((remainingMs % 3600000) / 60000);
  const lastMs = avail?.lastDonationDate
    ? Date.parse(avail.lastDonationDate)
    : NaN;
  const startMs = Number.isFinite(lastMs)
    ? lastMs
    : Number.isFinite(nextMs) && avail?.intervalDays
      ? nextMs - avail.intervalDays * DAY_MS
      : NaN;
  const progressPct =
    Number.isFinite(startMs) && Number.isFinite(nextMs) && nextMs > startMs
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(((clockMs - startMs) / (nextMs - startMs)) * 100),
          ),
        )
      : (avail?.progressPercent ?? 0);
  const noteCard = (text: string) => (
    <DCard style={{ padding: 16 }}>
      <Text style={{ ...textStyle("body"), color: d.text2, textAlign: align }}>
        {text}
      </Text>
    </DCard>
  );
  const sectionLine = (text: string) => (
    <View style={[styles.sectionLine, { flexDirection: rowDir }]}>
      <SectionLabel>{text}</SectionLabel>
      <View
        style={[
          styles.hairline,
          { backgroundColor: d.divider },
          isRTL ? { marginRight: 10 } : { marginLeft: 10 },
        ]}
      />
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("donorProfileTitle")} onBack={goBack} />
      {toast}
      <KeyboardFormView
        style={{ flex: 1, backgroundColor: d.canvasAlt }}
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Identity: name, location, online / offline */}
        <DCard style={styles.hero}>
          <Avatar
            letter={donor.fullName ?? "?"}
            uri={donor.profilePicture}
            size={72}
            fontSize={28}
          />
          <Text numberOfLines={2} style={[styles.name, { color: d.ink }]}>
            {donor.fullName}
          </Text>
          <View
            style={{
              flexDirection: rowDir,
              alignItems: "center",
              marginTop: 8,
              gap: 8,
              flexWrap: "wrap",
              justifyContent: "center",
            }}
          >
            <BloodTag group={donor.bloodType} big />
            {donor.verification?.verified ? (
              <StatusPill
                kind="ok"
                icon="verified"
                label={t("verifiedDonorBadge")}
              />
            ) : null}
          </View>
          <View
            style={{
              flexDirection: rowDir,
              alignItems: "center",
              marginTop: 8,
            }}
          >
            <Icon symbol="locationOn" size="small" tone="secondary" />
            <Text
              style={[
                styles.location,
                { color: d.text2 },
                isRTL ? { marginRight: 6 } : { marginLeft: 6 },
              ]}
            >
              {[
                [donor.district, donor.province].filter(Boolean).join(", "),
                distanceText,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
          {rank ? (
            <Text
              style={{ ...textStyle("label"), color: d.teal, marginTop: 6 }}
            >
              {t("rankInCityTemplate")
                .replace("{n}", String(rank.position))
                .replace("{city}", rank.city)}
            </Text>
          ) : null}
          <View
            style={{
              flexDirection: rowDir,
              alignItems: "center",
              marginTop: 10,
            }}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: donor.isOnline ? d.okIcon : d.muted },
              ]}
            />
            <Text
              style={[
                styles.onlineText,
                { color: donor.isOnline ? d.okIcon : d.muted },
                isRTL ? { marginRight: 6 } : { marginLeft: 6 },
              ]}
            >
              {onlineText}
            </Text>
          </View>
        </DCard>

        {/* Blood group · lives saved · availability */}
        <DCard style={[styles.statsCard, { flexDirection: rowDir }]}>
          {[
            {
              v: donor.bloodType,
              l: t("bloodGroupLabel2"),
              color: d.red,
              mono: true,
            },
            {
              v: String(totalDonations),
              l: t("donationsLabel"),
              color: d.ink,
              mono: false,
            },
            {
              v: donor.isAvailable ? t("yesLabel") : t("restingLabel"),
              l: t("availableLabelWord"),
              color: donor.isAvailable
                ? d.okIcon
                : resting
                  ? d.warnIcon
                  : d.muted,
              mono: false,
            },
          ].map((it, i) => (
            <View
              key={it.l}
              style={[
                styles.statCell,
                i > 0 &&
                  (isRTL
                    ? { borderRightWidth: 1, borderRightColor: d.divider }
                    : { borderLeftWidth: 1, borderLeftColor: d.divider }),
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.statValue,
                  {
                    color: it.color,
                    fontFamily: it.mono ? F.monoSemi : F.sansSemi,
                  },
                ]}
              >
                {it.v}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.statLabel, { color: d.muted }]}
              >
                {it.l}
              </Text>
            </View>
          ))}
        </DCard>

        {/* Resting donors: the same availability summary as their list card, right under the stats. */}
        {resting && requestState !== "open" ? (
          <DCard
            style={{
              paddingHorizontal: 14,
              paddingVertical: 10,
              marginBottom: 12,
              backgroundColor: d.warnBg,
              borderColor: d.warnBorder,
            }}
          >
            <AvailabilitySummary
              nextAvailableDate={avail?.nextAvailableDate}
              daysRemaining={avail?.daysRemaining}
            />
          </DCard>
        ) : null}

        {requestLine ? (
          <Text testID="donor-request-line" style={{ ...textStyle("label"), color: d.text2, textAlign: align, marginBottom: 12 }}>
            {requestLine}
          </Text>
        ) : null}

        {requestState === "open" ? (
          <>
            <DCard style={{ padding: 16, marginBottom: 12 }}>
              {donor.mobileNumber ? (
                <>
                  <Text style={[styles.fieldLabel, { color: d.muted, textAlign: align }]}>{t("contactLabel")}</Text>
                  <Text style={{ ...textStyle("bodyLarge", "semibold", "mono"), color: d.ink, textAlign: align }}>{donor.mobileNumber}</Text>
                </>
              ) : (
                <Text style={{ ...textStyle("body"), color: d.text2, textAlign: align }}>
                  {t("lc2OpenRequestLine").replace("{name}", (donor.fullName ?? "").split(" ")[0])}
                </Text>
              )}
            </DCard>
            <LargeButton label={t("lc2OpenRequest")} onPress={() => discovery.onOpenCard(donor.lifecycle!.openCardId!)} />
          </>
        ) : resting ? (
          <>
            {/* Calm, positive resting card: orange/blue, never an error state. */}
            <DCard
              style={{
                padding: 16,
                backgroundColor: d.warnBg,
                borderColor: d.warnBorder,
                marginBottom: 12,
              }}
            >
              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <Icon symbol="hourglass" size="medium" color={d.warnIcon} />
                <Text
                  style={[
                    {
                      flex: 1,
                      ...textStyle("h3"),
                      color: d.warnText,
                      textAlign: align,
                    },
                    isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                  ]}
                >
                  {t("restingProfileTitle")}
                </Text>
              </View>
              <Text
                style={{
                  ...textStyle("body"),
                  color: d.warnText,
                  textAlign: align,
                  marginBottom: 14,
                }}
              >
                {t("restingProfileIntro").replace(
                  "{name}",
                  (donor.fullName ?? "").split(" ")[0],
                )}
              </Text>

              <View style={{ flexDirection: rowDir, marginBottom: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: d.warnText, textAlign: align, opacity: 0.8 },
                    ]}
                  >
                    {t("lastDonationLabel")}
                  </Text>
                  <Text
                    style={{
                      ...textStyle("body", "semibold"),
                      color: d.warnText,
                      textAlign: align,
                    }}
                  >
                    {fmtDate(avail?.lastDonationDate)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: d.warnText, textAlign: align, opacity: 0.8 },
                    ]}
                  >
                    {t("nextAvailableLabel")}
                  </Text>
                  <Text
                    style={{
                      ...textStyle("body", "semibold"),
                      color: d.warnText,
                      textAlign: align,
                    }}
                  >
                    {fmtDate(avail?.nextAvailableDate)}
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.countdownBox,
                  { backgroundColor: d.infoBg, borderColor: d.infoBorder },
                ]}
              >
                <Text style={{ ...textStyle("label"), color: d.infoText }}>
                  {t("timeRemainingLabel")}
                </Text>
                <Text
                  style={{
                    ...textScale("h2"),
                    fontFamily: F.monoSemi,
                    color: d.infoIcon,
                    marginTop: 2,
                  }}
                >
                  {t("countdownTemplate")
                    .replace("{d}", String(cdD))
                    .replace("{h}", String(cdH))
                    .replace("{m}", String(cdM))}
                </Text>
              </View>

              <View style={{ marginTop: 14 }}>
                <View
                  style={{
                    flexDirection: rowDir,
                    justifyContent: "space-between",
                    marginBottom: 6,
                  }}
                >
                  <Text style={{ ...textStyle("label"), color: d.warnText }}>
                    {t("recoveryProgressLabel")}
                  </Text>
                  <Text
                    style={{
                      ...textStyle("label", "semibold"),
                      color: d.warnText,
                    }}
                  >
                    {t("recoveryPercentTemplate").replace(
                      "{p}",
                      String(progressPct),
                    )}
                  </Text>
                </View>
                <View style={[styles.track, { backgroundColor: d.track }]}>
                  <View
                    style={[
                      styles.trackFill,
                      { width: `${progressPct}%`, backgroundColor: d.teal },
                      isRTL ? { alignSelf: "flex-end" } : null,
                    ]}
                  />
                </View>
              </View>

              <Text
                style={{
                  ...textStyle("label", "regular"),
                  color: d.warnText,
                  textAlign: align,
                  marginTop: 12,
                  opacity: 0.9,
                }}
              >
                {t("restingAvailabilityNote")
                  .replace("{date}", fmtDate(avail?.nextAvailableDate))
                  .replace("{group}", donor.bloodType)}
              </Text>
            </DCard>

            {alertControls}
            <LargeButton
              label={t("findSimilarDonors")}
              variant="outline"
              onPress={findSimilar}
              style={{ marginTop: 10 }}
              icon={<Icon symbol="search" size="medium" tone="primary" />}
            />
          </>
        ) : notNow ? (
          <>
            <View testID="donor-not-now" style={{ marginBottom: 12 }}>
              {noteCard(t("donorCantTakeRequests"))}
            </View>
            {alertControls}
            <LargeButton
              label={t("findSimilarDonors")}
              variant="outline"
              onPress={findSimilar}
              style={{ marginTop: 10 }}
              icon={<Icon symbol="search" size="medium" tone="primary" />}
            />
          </>
        ) : (
          <>
            <LargeButton
              label={t("sendBloodRequestBtn")}
              variant="primary"
              disabled={blockedUntil != null}
              onPress={() => discovery.onSend(donor)}
            />
            {blockedUntil != null ? (
              <Text testID="donor-blocked-line" style={{ ...textStyle("label", "regular"), color: d.text2, textAlign: align, marginTop: 8 }}>
                {t(pktKey(blockedUntil) === pktKey(clockMs) ? "lc2RejectBlockLine" : "lc2RejectBlockLineTomorrow")
                  .replace("{name}", (donor.fullName ?? "").split(" ")[0])
                  .replace("{time}", pktClock(blockedUntil))}
              </Text>
            ) : null}
            {/* Opened from a delivered alert: the alert itself sent nothing (UI/UX R) */}
            {avail?.alert?.state === "delivered" ? (
              <Text
                testID="avail-nothing-sent"
                style={{
                  ...textStyle("label", "regular"),
                  color: d.text2,
                  textAlign: align,
                  marginTop: 8,
                }}
              >
                {t("availNothingSent").replace(
                  "{name}",
                  (donor.fullName ?? "").split(" ")[0],
                )}
              </Text>
            ) : null}
          </>
        )}

        {/* Never shown before an arrangement is confirmed (Q-DISC-2, board 09) */}
        {donor.mobileNumber ? null : (
          <DCard style={{ padding: 14, marginTop: 14, flexDirection: rowDir, alignItems: "center", gap: 10 }}>
            <Icon name="lock-closed-outline" size="medium" tone="secondary" />
            <View testID="donor-phone-hidden" style={{ flex: 1 }}>
              <Text style={{ ...textStyle("body", "semibold"), color: d.ink, textAlign: align }}>{t("lc2PhoneHiddenTitle")}</Text>
              <Text style={{ ...textStyle("label", "regular"), color: d.text2, textAlign: align }}>{t("lc2PhoneHiddenBody")}</Text>
            </View>
          </DCard>
        )}

        {/* Ratings & reviews - real ratings only; reviewers shown as a city. */}
        <View style={{ marginTop: 18 }}>
          {sectionLine(t("profileRatingsSection"))}
        </View>
        <DCard style={{ padding: 16 }}>
          {donor.reviews &&
          donor.reviews.count > 0 &&
          donor.reviews.average != null ? (
            <>
              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <Text
                  style={{
                    ...textScale("h1"),
                    fontFamily: F.sansSemi,
                    color: d.ink,
                  }}
                >
                  {donor.reviews.average.toFixed(1)}
                </Text>
                <View style={isRTL ? { marginRight: 12 } : { marginLeft: 12 }}>
                  <View style={{ flexDirection: rowDir }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Icon
                        key={n}
                        name={
                          n <= Math.round(donor.reviews!.average!)
                            ? "star"
                            : "star-outline"
                        }
                        size={16}
                        color={d.amber}
                      />
                    ))}
                  </View>
                  <Text
                    style={{
                      ...textStyle("label"),
                      color: d.muted,
                      marginTop: 2,
                    }}
                  >
                    {t("ratingsCountTemplate").replace(
                      "{n}",
                      String(donor.reviews.count),
                    )}
                  </Text>
                </View>
              </View>
              {(() => {
                const sum = [1, 2, 3, 4, 5].reduce(
                  (a, n) => a + (donor.reviews!.breakdown?.[String(n)] ?? 0),
                  0,
                );
                if (sum === 0) return null;
                return [5, 4, 3, 2, 1].map((n) => {
                  const c = donor.reviews!.breakdown?.[String(n)] ?? 0;
                  return (
                    <View
                      key={n}
                      style={{
                        flexDirection: rowDir,
                        alignItems: "center",
                        marginBottom: 6,
                      }}
                    >
                      <Text
                        style={{
                          ...textStyle("label", "regular", "mono"),
                          color: d.text2,
                          width: 14,
                          textAlign: "center",
                        }}
                      >
                        {n}
                      </Text>
                      <View
                        style={[
                          styles.track,
                          {
                            flex: 1,
                            marginHorizontal: 8,
                            backgroundColor: d.track,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.trackFill,
                            {
                              width: `${Math.round((c / sum) * 100)}%`,
                              backgroundColor: d.amber,
                            },
                            isRTL ? { alignSelf: "flex-end" } : null,
                          ]}
                        />
                      </View>
                      <Text
                        style={{
                          ...textStyle("label", "regular", "mono"),
                          color: d.muted,
                          width: 24,
                          textAlign: "center",
                        }}
                      >
                        {c}
                      </Text>
                    </View>
                  );
                });
              })()}
              {donor.reviews.recent.length > 0 ? (
                <View
                  style={{
                    marginTop: 10,
                    borderTopWidth: 1,
                    borderTopColor: d.divider,
                    paddingTop: 10,
                  }}
                >
                  {donor.reviews.recent.map((r, i) => (
                    <View
                      key={i}
                      style={{
                        flexDirection: rowDir,
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingVertical: 6,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: rowDir,
                          alignItems: "center",
                          flex: 1,
                        }}
                      >
                        <Icon name="star" size={14} color={d.amber} />
                        <Text
                          style={[
                            { ...textStyle("body", "semibold"), color: d.ink },
                            isRTL ? { marginRight: 4 } : { marginLeft: 4 },
                          ]}
                        >
                          {r.rating}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[
                            {
                              ...textStyle("label", "regular"),
                              color: d.text2,
                              flex: 1,
                            },
                            isRTL
                              ? { marginRight: 10, textAlign: "right" }
                              : { marginLeft: 10 },
                          ]}
                        >
                          {r.reviewerCity
                            ? t("reviewerTemplate").replace(
                                "{city}",
                                r.reviewerCity,
                              )
                            : t("reviewerAnon")}
                        </Text>
                      </View>
                      <Text
                        style={{
                          ...textStyle("label", "regular"),
                          color: d.muted,
                        }}
                      >
                        {fmtDate(r.date)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <Text
              style={{ ...textStyle("body"), color: d.text2, textAlign: align }}
            >
              {t("donorNoReviewsYet")}
            </Text>
          )}
        </DCard>

        {/* Achievements: donation milestones reached, derived from the real count. */}
        {donor.achievements && donor.achievements.length > 0 ? (
          <>
            <View style={{ marginTop: 18 }}>
              {sectionLine(t("profileAchievementsSection"))}
            </View>
            <View style={{ flexDirection: rowDir, flexWrap: "wrap", gap: 8 }}>
              {donor.achievements.map((a) => (
                <StatusPill
                  key={a.key}
                  kind="ok"
                  icon="volunteerActivism"
                  label={
                    a.threshold === 1
                      ? t("milestoneFirstDonation")
                      : t("milestoneTemplate").replace(
                          "{n}",
                          String(a.threshold),
                        )
                  }
                />
              ))}
            </View>
          </>
        ) : null}

        {/* Donation timeline: recipients are anonymised to a city. */}
        <View style={{ marginTop: 18 }}>
          {sectionLine(t("profileHistorySection"))}
        </View>
        <DCard style={{ padding: 16 }}>
          {donor.timeline && donor.timeline.length > 0 ? (
            donor.timeline.map((e, i) => (
              <View
                key={i}
                style={{
                  flexDirection: rowDir,
                  alignItems: "center",
                  paddingVertical: 7,
                }}
              >
                <View style={[styles.statusDot, { backgroundColor: d.teal }]} />
                <Text
                  style={[
                    {
                      flex: 1,
                      ...textStyle("body"),
                      color: d.ink,
                      textAlign: align,
                    },
                    isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                  ]}
                >
                  {e.recipientCity
                    ? t("donatedToTemplate").replace("{city}", e.recipientCity)
                    : t("donatedToAnon")}
                </Text>
                <Text
                  style={{ ...textStyle("label", "regular"), color: d.muted }}
                >
                  {fmtDate(e.date)}
                </Text>
              </View>
            ))
          ) : (
            <Text
              style={{ ...textStyle("body"), color: d.text2, textAlign: align }}
            >
              {t("noHistoryYet")}
            </Text>
          )}
        </DCard>
      </KeyboardFormView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: "center",
    paddingVertical: 22,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  name: { ...textStyle("h2"), marginTop: 12, textAlign: "center" },
  location: { ...textStyle("body") },
  onlineText: { ...textStyle("label") },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statsCard: { marginBottom: 12, overflow: "hidden" },
  statCell: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  statValue: { ...textScale("h2") },
  statLabel: { ...textStyle("bodySmall"), marginTop: 1 },
  fieldLabel: { ...textStyle("body", "semibold"), marginBottom: 6 },
  sectionLine: { alignItems: "center", marginBottom: 10 },
  hairline: { flex: 1, height: 1 },
  countdownBox: {
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  trackFill: { height: 8, borderRadius: 4 },
});
