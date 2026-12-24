import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import * as Location from "expo-location";
import {
  Avatar,
  BloodTag,
  Card as DCard,
  DetailHeader,
  FormField,
  LargeButton,
  SectionLabel,
  StatusPill,
} from "../../src/components/DesignKit";
import Dropdown from "../../src/components/Dropdown";
import { useDesign } from "../../src/theme/redesign";
import { F } from "../../src/theme/fonts";
import { useDonorRequests } from "../../src/context/DonorRequestsContext";
import Skeleton from "../../src/components/Skeleton";
import KeyboardFormView from "../../src/components/KeyboardFormView";
import { seekerApi } from "../../src/api/seeker";
import { fetchRequestEngine, type RequestEngine } from "../../src/api/requests";
import { getAddTarget } from "../../src/utils/lifecycleAddTarget";
import { getStartMethod } from "../../src/utils/lifecycleStartMethod";
import { addressApi, Address, AddressInput } from "../../src/api/address";
import { miscApi } from "../../src/api/misc";
import {
  pakistanLocations as fallbackLocations,
  provinces as fallbackProvinces,
} from "../../src/data/pakistanLocations";
import { resolveAreaFromCoords } from "../../src/utils/geo";
import { useAuth } from "../../src/context/AuthContext";
import { apiError } from "../../src/api/client";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import ScreenLoader from "../../src/components/ScreenLoader";
import { textStyle, textScale } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";
import AvailabilitySummary from "../../src/components/AvailabilitySummary";
import { useActionToast } from "../../src/components/ActionToast";
import { lang, pktDate } from "../../src/utils/lifecycleTime";
import {
  isAcceptedFamily,
  RequestStatus,
} from "../../src/utils/requestLifecycle";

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
  requestStatus: RequestStatus | null;
  requestId?: string | null;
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

const EMPTY_NEW_ADDRESS: AddressInput = {
  fullName: "",
  phone: "",
  province: "",
  city: "",
  addressLine: "",
};

// Was completely missing before — guided-search.tsx could list matching
// donors but tapping one did nothing. Backend's GET /seeker/details/:donorId
// already existed (it even masks the phone number until a request is
// accepted) — this screen is the piece that was never built to use it.
export default function DonorProfile() {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  // Shared request-status layer: a request sent here is visible on Seeker Home
  // and the Guided Search list immediately, and vice versa.
  const { setStatus, mergeStatuses } = useDonorRequests();

  const [fetchedDonor, setDonor] = useState<Donor | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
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

  // The seeker can send a request either by picking one of their saved
  // addresses, or by typing a brand-new one (or using live location) right
  // here without saving it. The backend now accepts either shape (addressId,
  // or plain seekerName/seekerPhone/seekerLocation) — see sendBloodRequest.js
  // — so this screen no longer forces "you must have a primary address
  // saved" before a request can go out.
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null,
  );
  const [useNewAddress, setUseNewAddress] = useState(false);
  const [newAddress, setNewAddress] = useState<AddressInput>(EMPTY_NEW_ADDRESS);
  const [locatingSelf, setLocatingSelf] = useState(false);

  // Region list — same backend-driven list + bundled fallback pattern used
  // on manage-addresses.tsx / the Home notify flow.
  const [locations, setLocations] =
    useState<Record<string, string[]>>(fallbackLocations);
  const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);

  // The donor as fetched, overlaid with any status already recorded in the
  // shared layer (e.g. a request sent from the Donors List a moment ago).
  const donor = fetchedDonor ? mergeStatuses([fetchedDonor])[0] : null;

  const load = async () => {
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
  };

  useEffect(() => {
    load();
  }, [id]);

  // Tick the countdown once a minute, only while the donor is resting.
  const isResting = !!fetchedDonor?.availability?.isResting;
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
    fetchedDonor?.availability?.nextAvailableDate ?? null;
  useEffect(() => {
    if (!isResting || !nextAvailableIso || reloadedAtZeroRef.current) return;
    if (Date.parse(nextAvailableIso) - (nowMs + serverOffsetRef.current) <= 0) {
      reloadedAtZeroRef.current = true;
      load();
    }
  }, [nowMs, isResting, nextAvailableIso]);

  useEffect(() => {
    miscApi
      .getRegions()
      .then((res) => {
        const regions = res.data.regions ?? [];
        if (regions.length > 0) {
          setLocations(
            Object.fromEntries(regions.map((r: any) => [r.province, r.cities])),
          );
          setProvinceList(regions.map((r: any) => r.province));
        }
      })
      .catch(() => {});
  }, []);

  // Re-check on every focus so coming back from /manage-addresses after
  // adding one immediately shows it in the picker, no manual refresh needed.
  const loadAddresses = useCallback(async () => {
    try {
      const res = await addressApi.list();
      const list = res.data.data ?? [];
      setAddresses(list);
      setSelectedAddressId((prev) => {
        if (prev && list.some((a) => a._id === prev)) return prev;
        const primary = list.find((a) => a.isPrimary);
        return (primary ?? list[0])?._id ?? null;
      });
      // No saved addresses at all — go straight to the "enter a new
      // address" form instead of showing an empty picker.
      setUseNewAddress((prev) => (list.length === 0 ? true : prev));
    } catch {
      setAddresses([]);
      setSelectedAddressId(null);
      setUseNewAddress(true);
    } finally {
      setAddressesLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAddresses();
    }, [loadAddresses]),
  );

  // Which engine sends new requests: the server's answer only (TB-5). While the
  // REQUEST_LIFECYCLE_V2 switch is off it is "legacy" and this screen is unchanged.
  const [engine, setEngine] = useState<RequestEngine>("legacy");
  useEffect(() => {
    let alive = true;
    fetchRequestEngine().then((e) => alive && setEngine(e));
    return () => {
      alive = false;
    };
  }, []);

  const startSend = () => {
    if (engine === "v2" && donor) {
      // Adding a donor to an existing request (Add / Find Another Donor), if the
      // seeker came here from that request's card.
      const target = getAddTarget(donor.bloodType);
      router.push({
        pathname: "/lifecycle/new",
        params: {
          donorId: id,
          donorName: donor.fullName ?? "",
          bloodGroup: donor.bloodType,
          ...(target ? { requestId: target.requestId } : {}),
          // The method chosen in "Start a request" or Guided Search's method step
          ...(!target && getStartMethod() ? { method: getStartMethod() as string } : {}),
        },
      });
      return;
    }
    setNewAddress((f) => ({ ...f, fullName: f.fullName || user?.name || "" }));
    setConfirming(true);
  };

  // Live-location capture for the inline "new address" form — same
  // resolveAreaFromCoords reverse-geocode helper used on manage-addresses.tsx,
  // plus a best-effort street-level guess for the address line.
  const useMyLocation = async () => {
    setLocatingSelf(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        alert(t("permissionNeededTitle"), t("locationAccessPinDesc"));
        return;
      }
      const pos = await Location.getCurrentPositionAsync({});
      const coords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      const { province, city } = await resolveAreaFromCoords(
        coords.latitude,
        coords.longitude,
        provinceList,
        locations,
      );

      if (!province) {
        alert(t("couldntGetLocationTitle"), t("tryTappingMapInstead"));
        return;
      }
      setNewAddress((prev) => ({ ...prev, province, city: city ?? prev.city }));

      try {
        const [place] = await Location.reverseGeocodeAsync(coords);
        const guessedAddress = place
          ? [place.name, place.street, place.district]
              .filter(Boolean)
              .join(", ")
          : "";
        if (guessedAddress) {
          setNewAddress((prev) =>
            prev.addressLine ? prev : { ...prev, addressLine: guessedAddress },
          );
        }
      } catch {
        // Street-line guess is a convenience only — province/city already filled in either way.
      }
    } catch {
      alert(t("couldntGetLocationTitle"), t("tryTappingMapInstead"));
    } finally {
      setLocatingSelf(false);
    }
  };

  const sendRequest = async () => {
    let payload: Parameters<typeof seekerApi.sendRequest>[1];

    if (!useNewAddress) {
      if (!selectedAddressId) {
        alert(t("missingInfoTitle"), t("selectAddressPrompt"));
        return;
      }
      payload = {
        requestedBloodType: donor!.bloodType,
        addressId: selectedAddressId,
      };
    } else {
      const { fullName, phone, province, city, addressLine } = newAddress;
      if (
        !fullName.trim() ||
        !phone.trim() ||
        !province ||
        !city ||
        !addressLine.trim()
      ) {
        alert(t("missingInfoTitle"), t("fillAllAddressFields"));
        return;
      }
      payload = {
        requestedBloodType: donor!.bloodType,
        seekerName: fullName.trim(),
        seekerPhone: phone.trim(),
        seekerLocation: { province, city, addressLine: addressLine.trim() },
      };
    }

    setSending(true);
    try {
      const res = await seekerApi.sendRequest(id, payload);
      setStatus(id, "pending", res?.data?.request?._id ?? null);
      alert(
        t("requestSentTitle"),
        t("donorNotifiedTemplate").replace("{name}", donor?.fullName ?? ""),
      );
      load();
      setConfirming(false);
    } catch (err: any) {
      if (err?.response?.data?.requiresAddress) {
        // Edge case only — e.g. a picked saved address was deleted elsewhere
        // moments earlier. Drop into the new-address form instead of a dead end.
        setUseNewAddress(true);
        alert(t("addressRequiredTitle"), t("addressRequiredBody"));
        return;
      }
      alert(t("couldNotSendRequest"), apiError(err).message);
    } finally {
      setSending(false);
    }
  };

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
  const avail = donor.availability;
  const resting = !!avail?.isResting;
  const subscribed = subscribedOverride ?? !!avail?.isSubscribed;
  // Opened from an old notification, or changed since the search: the donor can't take
  // a request now. The reason is never shown (it could reveal another seeker's
  // arrangement). Reasons on the seeker's own side (already requested) keep Send
  // request, whose refusal explains them.
  const notNow = !resting && (!donor.isAvailable || !!avail?.alertOffered);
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
  const clockNow = nowMs + serverOffsetRef.current;
  const nextMs = avail?.nextAvailableDate
    ? Date.parse(avail.nextAvailableDate)
    : NaN;
  const remainingMs = Number.isFinite(nextMs)
    ? Math.max(0, nextMs - clockNow)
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
            Math.round(((clockNow - startMs) / (nextMs - startMs)) * 100),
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
  const textLink = (text: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ marginBottom: 14, alignSelf: isRTL ? "flex-end" : "flex-start" }}
    >
      <Text style={{ ...textStyle("body", "semibold"), color: d.teal }}>
        {text}
      </Text>
    </Pressable>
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
        {resting && !isAcceptedFamily(donor.requestStatus) ? (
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

        {isAcceptedFamily(donor.requestStatus) ? (
          <>
            <DCard style={{ padding: 16, marginBottom: 12 }}>
              <Text
                style={[
                  styles.fieldLabel,
                  { color: d.muted, textAlign: align },
                ]}
              >
                {t("contactLabel")}
              </Text>
              {donor.mobileNumber ? (
                <Text
                  style={{
                    ...textStyle("bodyLarge", "semibold", "mono"),
                    color: d.ink,
                    textAlign: align,
                  }}
                >
                  {donor.mobileNumber}
                </Text>
              ) : (
                // The donor's number is only shared once the arrangement is
                // confirmed (enforced by the server); chat works meanwhile.
                <Text
                  style={{
                    ...textStyle("bodySmall"),
                    color: d.muted,
                    textAlign: align,
                  }}
                >
                  {t("contactAfterArrangementForSeeker")}
                </Text>
              )}
            </DCard>
            <LargeButton
              label={t("chatWithDonor")}
              onPress={() =>
                router.push({
                  pathname: "/chat/[requestId]",
                  params: { requestId: donor.requestId ?? donor._id },
                })
              }
            />
          </>
        ) : donor.requestStatus === "pending" ? (
          <DCard
            tone="soft"
            style={{
              padding: 16,
              flexDirection: rowDir,
              alignItems: "center",
              backgroundColor: d.warnBg,
              borderColor: d.warnBorder,
            }}
          >
            <Icon symbol="check" size="medium" color={d.warnIcon} />
            <Text
              style={[
                {
                  flex: 1,
                  ...textStyle("body"),
                  color: d.warnText,
                  textAlign: align,
                },
                isRTL ? { marginRight: 10 } : { marginLeft: 10 },
              ]}
            >
              {t("requestSentWaitingTemplate").replace(
                "{name}",
                donor.fullName,
              )}
            </Text>
          </DCard>
        ) : donor.requestStatus === "completed" ? (
          noteCard(t("alreadyCompletedDonation"))
        ) : confirming ? (
          <DCard style={{ padding: 16 }}>
            <Text
              style={{
                ...textStyle("h3"),
                color: d.ink,
                marginBottom: 4,
                textAlign: align,
              }}
            >
              {t("sendARequest")}
            </Text>
            <Text
              style={{
                ...textStyle("label", "regular"),
                color: d.text2,
                marginBottom: 16,
                textAlign: align,
              }}
            >
              {t("requestWillUseAddressNote")}
            </Text>

            {addressesLoading ? (
              <View style={{ marginBottom: 14 }}>
                <Skeleton width="70%" height={14} style={{ marginBottom: 8 }} />
                <Skeleton width="90%" height={12} />
              </View>
            ) : !useNewAddress ? (
              <>
                {sectionLine(t("chooseAddressLabel"))}
                {addresses.map((a) => {
                  const selected = selectedAddressId === a._id;
                  return (
                    <Pressable
                      key={a._id}
                      onPress={() => setSelectedAddressId(a._id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      style={[
                        styles.addressBox,
                        {
                          borderColor: selected ? d.teal : d.border,
                          backgroundColor: selected ? d.tealTint : d.surface,
                        },
                      ]}
                    >
                      <View
                        style={{
                          flexDirection: rowDir,
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                        }}
                      >
                        <Text
                          style={{
                            ...textStyle("button"),
                            color: d.ink,
                            flex: 1,
                            textAlign: align,
                          }}
                        >
                          {a.fullName}
                          {a.isPrimary ? `  ·  ${t("primaryLabel")}` : ""}
                        </Text>
                        <Icon
                          name={
                            selected ? "radio-button-on" : "radio-button-off"
                          }
                          size="medium"
                          color={selected ? d.teal : d.muted}
                        />
                      </View>
                      <Text
                        style={{
                          ...textStyle("label", "regular", "mono"),
                          color: d.text2,
                          marginTop: 2,
                          textAlign: align,
                        }}
                      >
                        {a.phone}
                      </Text>
                      <View
                        style={{
                          flexDirection: rowDir,
                          alignItems: "flex-start",
                          marginTop: 6,
                        }}
                      >
                        <Icon
                          name="location-outline"
                          size={15}
                          tone="secondary"
                          style={{ marginTop: 2 }}
                        />
                        <Text
                          style={{
                            ...textStyle("label", "regular"),
                            color: d.text2,
                            marginLeft: isRTL ? 0 : 6,
                            marginRight: isRTL ? 6 : 0,
                            flex: 1,
                            textAlign: align,
                          }}
                        >
                          {a.addressLine}, {a.city}, {a.province}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
                {textLink(t("useNewAddressAction"), () =>
                  setUseNewAddress(true),
                )}
              </>
            ) : (
              <>
                <View style={{ marginBottom: 14 }}>
                  <FormField
                    label={t("fullNameLabel")}
                    value={newAddress.fullName}
                    onChangeText={(v) =>
                      setNewAddress((f) => ({ ...f, fullName: v }))
                    }
                  />
                </View>
                <View style={{ marginBottom: 14 }}>
                  <FormField
                    label={t("phoneNumberLabel")}
                    value={newAddress.phone}
                    onChangeText={(v) =>
                      setNewAddress((f) => ({ ...f, phone: v }))
                    }
                    keyboardType="phone-pad"
                  />
                </View>
                <Text
                  style={[
                    styles.fieldLabel,
                    { color: d.ink, textAlign: align },
                  ]}
                >
                  {t("provinceLabel")}
                </Text>
                <View style={{ marginBottom: 14 }}>
                  <Dropdown
                    compact
                    label={t("provinceLabel")}
                    value={newAddress.province || null}
                    options={provinceList}
                    onSelect={(v) =>
                      setNewAddress((f) => ({ ...f, province: v, city: "" }))
                    }
                  />
                </View>
                <Text
                  style={[
                    styles.fieldLabel,
                    { color: d.ink, textAlign: align },
                  ]}
                >
                  {t("cityLabel")}
                </Text>
                <View style={{ marginBottom: 14 }}>
                  <Dropdown
                    compact
                    label={t("cityLabel")}
                    value={newAddress.city || null}
                    options={
                      newAddress.province
                        ? (locations[newAddress.province] ?? [])
                        : []
                    }
                    onSelect={(v) => setNewAddress((f) => ({ ...f, city: v }))}
                    disabled={!newAddress.province}
                  />
                </View>
                <View style={{ marginBottom: 14 }}>
                  <FormField
                    label={t("addressLineLabel")}
                    value={newAddress.addressLine}
                    onChangeText={(v) =>
                      setNewAddress((f) => ({ ...f, addressLine: v }))
                    }
                  />
                </View>

                {textLink(
                  locatingSelf ? t("locatingEllipsis") : t("orUseLiveLocation"),
                  useMyLocation,
                )}
                {addresses.length > 0 &&
                  textLink(t("useSavedAddressAction"), () =>
                    setUseNewAddress(false),
                  )}
              </>
            )}

            <LargeButton
              label={t("confirmAndSendAction")}
              onPress={sendRequest}
              disabled={sending}
            />
            <LargeButton
              label={t("cancel")}
              variant="outline"
              onPress={() => setConfirming(false)}
              disabled={sending}
              style={{ marginTop: 10 }}
            />
          </DCard>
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
              onPress={startSend}
            />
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
  addressBox: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
  },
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
