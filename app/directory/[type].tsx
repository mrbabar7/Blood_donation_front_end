import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  ScrollView,
  TextInput,
  Pressable,
  StyleSheet,
  Linking,
  Image,
  LayoutAnimation,
  Platform,
  UIManager,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Location from "expo-location";
import { directoryApi, OrgType } from "../../src/api/directory";
import { workspaceApi } from "../../src/api/organizations";

const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
import { useAuth } from "../../src/context/AuthContext";
import RequireAuth from "../../src/components/RequireAuth";
import { useGuestLayout } from "../../src/components/GuestLayout";
import { useLanguage } from "../../src/context/LanguageContext";
import Skeleton from "../../src/components/Skeleton";
import ReserveBloodModal from "../../src/components/ReserveBloodModal";
import { useOrgText, OrgTextKey } from "../../src/i18n/organizationTranslations";
import AmbulanceRequestBanner from "../../src/components/AmbulanceRequestBanner";
import { LinearGradient } from "expo-linear-gradient";
import { Card, DetailHeader, SmallButton } from "../../src/components/DesignKit";
import { orgTypeMeta } from "../../src/constants/orgTypeMeta";
import { CARE_FILTERS, careFilterLabel, careFilterParams } from "../../src/organizations/hospitalFilters";
import { getOpenStatus } from "../../src/utils/openStatus";
import { haversineKm, formatKm } from "../../src/utils/distance";
import { timeAgo } from "../../src/utils/timeAgo";
import { useDesign } from "../../src/theme/redesign";
import { BUTTON_RADIUS } from "../../src/theme/tokens";
import { textStyle, inputStyle } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";
import FallbackImage from "../../src/components/FallbackImage";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type Entry = {
  _id: string;
  name: string;
  address: string;
  timing: string;
  phone?: string;
  category?: string[];
  operatingDays?: string[];
  website?: string;
  user?: string;
  isVerified?: boolean;
  image?: string;
  updatedAt?: string;
  stock?: { bloodGroup: string; level: string }[];
  stockUpdatedAt?: string | null;
  // Verified blood banks (F2 onwards): the organization and branch behind the listing.
  organizationId?: string | null;
  // Ambulances: a verified service that takes requests in the app.
  bookable?: boolean;
  branchId?: string | null;
  // Structured hours + coordinates saved by the registration form; `distanceKm`
  // is added by the server (or computed on-device) once the phone's position is known.
  open24h?: boolean;
  openMinutes?: number | null;
  closeMinutes?: number | null;
  location?: { latitude?: number | null; longitude?: number | null };
  // Normalized address; legacy listings only have the single `address` string above.
  addressDetails?: { province?: string; city?: string; fullAddress?: string };
  distanceKm?: number | null;
};

// Stable no-op so the signed-in screen's memoized rows never see a new prop.
const noop = () => {};

// Listings are fetched 10 at a time (server-side cursor pagination).
const DIRECTORY_PAGE_SIZE = 10;

type Coords = { latitude: number; longitude: number };
const hasCoords = (l?: {
  latitude?: number | null;
  longitude?: number | null;
}) =>
  !!l &&
  typeof l.latitude === "number" &&
  typeof l.longitude === "number" &&
  !(l.latitude === 0 && l.longitude === 0);

// Addresses geocoded on-device for listings saved without coordinates, kept for
// the session so scrolling back never re-geocodes.
const geocodeCache = new Map<string, Coords | null>();

type DesignTokens = ReturnType<typeof useDesign>;

// Photo placeholder: soft diagonal stripes with a mono "FACILITY PHOTO" caption,
// shown until a facility uploads a real picture.
function Stripes({ d }: { d: DesignTokens }) {
  return (
    <View
      style={[
        StyleSheet.absoluteFillObject,
        { backgroundColor: d.stripeA, overflow: "hidden" },
      ]}
      pointerEvents="none"
    >
      {Array.from({ length: 22 }).map((_, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            top: -120,
            left: -60 + i * 34,
            width: 17,
            height: 520,
            backgroundColor: d.stripeB,
            transform: [{ rotate: "45deg" }],
          }}
        />
      ))}
    </View>
  );
}

// Per-level colours for the stock chips: high = green, medium = amber, low = red.
const levelStyle = (level: string, d: DesignTokens) =>
  level === "high"
    ? { bg: d.okBg, border: d.okBorder, text: d.okText }
    : level === "medium"
      ? { bg: d.warnBg, border: d.warnBorder, text: d.warnText }
      : {
          bg: d.redTint,
          border: d.dark ? d.red + "55" : "#F1CFCB",
          text: d.red,
        };

// Extracted + memoized so FlatList only re-renders the one row whose expanded
// state actually changed, not every visible card, on every tap.
const EntryCard = React.memo(function EntryCard({
  entry,
  type,
  open,
  onToggle,
  isOwner,
  d,
  router,
  t,
  isRTL,
  onReserve,
  guest,
  onLoginRequired,
  highlightGroup,
  pos,
}: {
  highlightGroup: string | null;
  pos: Coords | null;
  guest: boolean;
  onLoginRequired: () => void;
  onReserve: (entry: Entry) => void;
  entry: Entry;
  type: OrgType;
  open: boolean;
  onToggle: () => void;
  isOwner: boolean;
  d: DesignTokens;
  router: ReturnType<typeof useRouter>;
  t: (key: any) => string;
  isRTL: boolean;
}) {
  const { t: orgT } = useOrgText();
  const call = (phone?: string) => phone && Linking.openURL(`tel:${phone}`);
  // Static directions: the saved coordinates when the listing has them (exact pin),
  // otherwise the written address. No live position is involved.
  const directions = () =>
    Linking.openURL(
      `https://maps.google.com/?q=${
        hasCoords(entry.location)
          ? `${entry.location!.latitude},${entry.location!.longitude}`
          : encodeURIComponent(entry.address)
      }`,
    );
  const meta = orgTypeMeta[type];
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  const handleToggle = () => {
    LayoutAnimation.configureNext(
      LayoutAnimation.create(
        220,
        LayoutAnimation.Types.easeInEaseOut,
        LayoutAnimation.Properties.opacity,
      ),
    );
    onToggle();
  };

  // Opening-hours line: green when the facility is open, amber when it is
  // about to close, muted when closed; the raw text when it can't be parsed.
  const status = getOpenStatus(entry.timing, new Date(), entry);
  let timeText = entry.timing;
  let timeColor = d.text2;
  if (status?.kind === "always") {
    timeColor = d.okIcon;
  } else if (status?.kind === "open") {
    const soon = status.minsLeft <= 120;
    timeText = (soon ? t("dtClosesAt") : t("dtOpenUntil")).replace(
      "{time}",
      status.endLabel,
    );
    timeColor = soon ? d.warnIcon : d.okIcon;
  } else if (status?.kind === "closed") {
    timeText = t("dtClosedOpens").replace("{time}", status.startLabel);
    timeColor = d.muted;
  }

  const stock = (type === "bloodbanks" ? (entry.stock ?? []) : [])
    .filter((s) => s.level !== "none")
    // The blood group being searched for comes first.
    .sort((a, b) => Number(b.bloodGroup === highlightGroup) - Number(a.bloodGroup === highlightGroup));

  // Other public branches of the same organization, loaded when the card opens.
  const [otherBranches, setOtherBranches] = useState<Entry[] | null>(null);
  useEffect(() => {
    if (!open || type !== "bloodbanks" || !entry.organizationId || otherBranches) return;
    let alive = true;
    directoryApi
      .bloodBank(entry._id, pos ? { lat: pos.latitude, lng: pos.longitude } : null)
      .then((r) => alive && setOtherBranches((r.otherBranches ?? []) as Entry[]))
      .catch(() => alive && setOtherBranches([]));
    return () => {
      alive = false;
    };
  }, [open, type, entry._id, entry.organizationId, pos, otherBranches]);
  const levelWord = (l: string) =>
    l === "high"
      ? t("levelHigh")
      : l === "medium"
        ? t("levelMedium")
        : t("levelLow");
  const hasDirections = !!entry.address || hasCoords(entry.location);
  const addressLine =
    entry.distanceKm != null
      ? `${entry.address} · ${t("dirKm").replace("{km}", formatKm(entry.distanceKm))}`
      : entry.address;

  return (
    <View
      style={[
        styles.cardShell,
        { backgroundColor: d.surface, borderColor: d.border },
      ]}
    >
      <Pressable
        onPress={handleToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        {/* Photo area with the type badge and the VERIFIED pill floated on top. */}
        <View style={styles.photo}>
          {entry.image ? (
            <FallbackImage
              source={{ uri: entry.image }}
              style={StyleSheet.absoluteFillObject}
              resizeMode="cover"
              fallback={<Stripes d={d} />}
            />
          ) : (
            <>
              <Stripes d={d} />
              <Text
                style={[
                  styles.photoCaption,
                  { color: d.muted },
                  isRTL ? { right: 14 } : { left: 14 },
                ]}
              >
                {t("dtFacilityPhoto").toUpperCase()}
              </Text>
            </>
          )}
          <View style={[styles.photoTop, { flexDirection: rowDir }]}>
            <View style={[styles.badge, { backgroundColor: d.surface }]}>
              {type === "bloodbanks" ? (
                <Icon symbol="bloodtype" size="medium" color={d.red} />
              ) : (
                <Icon name={meta.icon} size="medium" color={meta.color} />
              )}
            </View>
            {entry.isVerified && (
              <View
                style={[
                  styles.verifiedPill,
                  { backgroundColor: d.surface, flexDirection: rowDir },
                ]}
              >
                <Icon symbol="verified" size="medium" tone="active" />
                <Text
                  style={[
                    styles.verifiedText,
                    { color: d.teal },
                    isRTL ? { marginRight: 7 } : { marginLeft: 7 },
                  ]}
                >
                  {t("verifiedBadge")}
                </Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.body}>
          <Text
            numberOfLines={2}
            style={[styles.name, { color: d.ink, textAlign: align }]}
          >
            {entry.name}
          </Text>
          <View
            style={{
              flexDirection: rowDir,
              alignItems: "center",
              marginTop: 9,
            }}
          >
            <Icon symbol="locationOn" size="medium" tone="secondary" />
            <Text
              numberOfLines={2}
              style={[
                styles.meta,
                { color: d.text2, textAlign: align, flex: 1 },
                isRTL ? { marginRight: 11 } : { marginLeft: 11 },
              ]}
            >
              {addressLine}
            </Text>
          </View>
          <View
            style={{
              flexDirection: rowDir,
              alignItems: "center",
              marginTop: 9,
            }}
          >
            <Icon symbol="schedule" size="medium" color={timeColor} />
            <Text
              numberOfLines={1}
              style={[
                styles.meta,
                { color: timeColor, textAlign: align, flexShrink: 1 },
                isRTL ? { marginRight: 11 } : { marginLeft: 11 },
              ]}
            >
              {timeText}
            </Text>
          </View>

          {stock.length > 0 && (
            <>
              {open && (
                <View
                  style={[
                    styles.stockHead,
                    { flexDirection: rowDir, borderTopColor: d.divider },
                  ]}
                >
                  <Text style={[styles.stockLabel, { color: d.muted }]}>
                    {t("dtBloodStock").toUpperCase()}
                  </Text>
                  {!!(entry.stockUpdatedAt ?? entry.updatedAt) && (
                    <Text style={[styles.stockUpdated, { color: d.muted }]}>
                      {t("dtUpdated").replace(
                        "{when}",
                        timeAgo((entry.stockUpdatedAt ?? entry.updatedAt)!, t),
                      )}
                    </Text>
                  )}
                </View>
              )}
              <View
                style={[
                  styles.chips,
                  { flexDirection: rowDir },
                  !open && { marginTop: 14 },
                ]}
              >
                {stock.map((s) => {
                  const c = levelStyle(s.level, d);
                  const picked = s.bloodGroup === highlightGroup;
                  return (
                    <View
                      key={s.bloodGroup}
                      style={[
                        styles.chip,
                        { backgroundColor: c.bg, borderColor: picked ? c.text : c.border, borderWidth: picked ? 2 : StyleSheet.hairlineWidth },
                      ]}
                    >
                      <Text
                        style={{
                          ...textStyle("body", "semibold"),
                          color: c.text,
                        }}
                      >
                        {s.bloodGroup.replace("-", "−")} {levelWord(s.level)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </>
          )}
        </View>
      </Pressable>

      {open && (
        <View style={[styles.expanded, { borderTopColor: d.divider }]}>
          {!!entry.category?.length && (
            <View
              style={{
                flexDirection: rowDir,
                flexWrap: "wrap",
                gap: 6,
                marginBottom: 12,
              }}
            >
              {entry.category.map((c) => (
                <View
                  key={c}
                  style={[
                    styles.tag,
                    { backgroundColor: d.canvasAlt, borderColor: d.borderSoft },
                  ]}
                >
                  <Text
                    style={{
                      ...textStyle("bodySmall"),
                      color: d.text2,
                    }}
                  >
                    {c}
                  </Text>
                </View>
              ))}
            </View>
          )}
          <View style={[styles.actions, { flexDirection: rowDir }]}>
            {!!entry.phone && (
              <Pressable
                onPress={() => (guest ? onLoginRequired() : call(entry.phone))}
                accessibilityRole="button"
                style={[
                  styles.actionBtn,
                  {
                    borderWidth: 1,
                    borderColor: d.border,
                    backgroundColor: d.surface,
                  },
                ]}
              >
                <Icon name="call" size="medium" tone="active" />
                <Text style={[styles.actionText, { color: d.ink }]}>
                  {t("callAction")}
                </Text>
              </Pressable>
            )}
            {hasDirections && (
              <Pressable
                onPress={directions}
                accessibilityRole="button"
                style={[styles.actionBtn, { backgroundColor: d.buttonBottom, overflow: "hidden" }]}
              >
                <LinearGradient pointerEvents="none" colors={[d.buttonTop, d.buttonBottom]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
                <Icon name="navigate-outline" size="medium" tone="white" />
                <Text style={[styles.actionText, { color: "#FFFFFF" }]}>
                  {t("directionsAction")}
                </Text>
              </Pressable>
            )}
          </View>

          {/* Type-specific actions keep their place under the contact row. */}
          {type === "bloodbanks" && !isOwner && (
            <Pressable
              onPress={() => (guest ? onLoginRequired() : onReserve(entry))}
              accessibilityRole="button"
              style={[styles.wideBtn, { backgroundColor: d.red, overflow: "hidden" }]}
            >
              <LinearGradient pointerEvents="none" colors={["#EA5D72", d.red]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
              <Icon symbol="bloodtype" size="medium" tone="white" />
              <Text style={[styles.actionText, { color: "#FFFFFF" }]}>
                {t("reserveBloodAction")}
              </Text>
            </Pressable>
          )}
          {type === "hospitals" && entry.bookable && (
            <Pressable
              onPress={() => (guest ? onLoginRequired() : router.push({ pathname: "/hospital/[listingId]", params: { listingId: entry._id, name: entry.name } }))}
              accessibilityRole="button"
              style={[styles.wideBtn, { backgroundColor: d.red, overflow: "hidden" }]}
            >
              <LinearGradient pointerEvents="none" colors={["#EA5D72", d.red]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
              <Icon name="medkit-outline" size="medium" tone="white" />
              <Text style={[styles.actionText, { color: "#FFFFFF" }]}>{orgT("hospitalServicesAction")}</Text>
            </Pressable>
          )}
          {type === "ambulances" && entry.bookable && (
            <Pressable
              onPress={() =>
                guest ? onLoginRequired() : router.push({ pathname: "/ambulance-request/[listingId]", params: { listingId: entry._id, name: entry.name } })
              }
              accessibilityRole="button"
              style={[styles.wideBtn, { backgroundColor: d.red, overflow: "hidden" }]}
            >
              <LinearGradient pointerEvents="none" colors={["#EA5D72", d.red]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
              <Icon name="medkit-outline" size="medium" tone="white" />
              <Text style={[styles.actionText, { color: "#FFFFFF" }]}>{orgT("requestAmbulance")}</Text>
            </Pressable>
          )}
          {type === "bloodbanks" && open && otherBranches && otherBranches.length > 0 && (
            <View style={{ marginTop: 12 }}>
              <Text style={[styles.stockLabel, { color: d.muted, textAlign: align }]}>{t("dtOtherBranches").toUpperCase()}</Text>
              {otherBranches.map((b) => (
                <Pressable
                  key={b._id}
                  onPress={() =>
                    Linking.openURL(
                      `https://maps.google.com/?q=${hasCoords(b.location) ? `${b.location!.latitude},${b.location!.longitude}` : encodeURIComponent(b.addressDetails?.fullAddress ?? b.name)}`,
                    )
                  }
                  accessibilityRole="button"
                  style={{ flexDirection: rowDir, alignItems: "center", paddingVertical: 6, gap: 8 }}
                >
                  <Icon name="location-outline" size="small" tone="secondary" />
                  <Text style={{ ...textStyle("body"), color: d.ink, flex: 1, textAlign: align }} numberOfLines={1}>
                    {b.name}
                    {b.addressDetails?.city ? ` · ${b.addressDetails.city}` : ""}
                  </Text>
                  {typeof b.distanceKm === "number" && <Text style={{ ...textStyle("body"), color: d.muted }}>{b.distanceKm} km</Text>}
                </Pressable>
              ))}
            </View>
          )}
          {type === "bloodbanks" && isOwner && !!entry.organizationId && (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/organization/inventory/[orgId]",
                  params: { orgId: entry.organizationId!, ...(entry.branchId ? { branchId: entry.branchId } : {}) },
                })
              }
              accessibilityRole="button"
              style={[styles.wideBtn, { backgroundColor: d.amber }]}
            >
              <Icon name="cube-outline" size="medium" tone="white" />
              <Text style={[styles.actionText, { color: "#FFFFFF" }]}>
                {t("dtManageInventory")}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <Pressable
        onPress={handleToggle}
        accessibilityRole="button"
        style={[
          styles.toggle,
          { borderTopColor: d.divider, flexDirection: rowDir },
        ]}
      >
        <Text style={[styles.toggleText, { color: d.muted }]}>
          {open ? t("dtCollapse") : t("dtContact")}
        </Text>
        <Icon
          symbol={open ? "expandLess" : "expandMore"}
          size="medium"
          tone="secondary"
        />
      </Pressable>
    </View>
  );
});

// Mirrors the card's shape (photo block + title + two meta lines) so the
// loading state doesn't jump once real data arrives.
const DirectoryCardSkeleton = ({ d }: { d: DesignTokens }) => (
  <View
    style={[
      styles.cardShell,
      { backgroundColor: d.surface, borderColor: d.border },
    ]}
  >
    <Skeleton width="100%" height={140} radius={0} />
    <View style={styles.body}>
      <Skeleton width="70%" height={18} style={{ marginBottom: 12 }} />
      <Skeleton width="55%" height={13} style={{ marginBottom: 10 }} />
      <Skeleton width="35%" height={13} />
    </View>
  </View>
);

function FilterChip({
  label,
  on,
  onPress,
  d,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  d: DesignTokens;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[
        styles.filterChip,
        {
          backgroundColor: on ? d.buttonBottom : d.surface,
          borderColor: on ? d.buttonBottom : d.border,
        },
      ]}
    >
      <Text
        style={{
          ...textStyle("button"),
          color: on ? "#FFFFFF" : d.ink,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function DirectoryListScreen() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { t: orgT } = useOrgText();
  const router = useRouter();
  const { user } = useAuth();
  // Non-null only inside <GuestLayout> (the /guest/directory flow).
  const guestLayout = useGuestLayout();
  const guest = !!guestLayout;
  const requireLogin = guestLayout?.requireLogin ?? noop;
  const { type, q, group } = useLocalSearchParams<{ type: OrgType; q?: string; group?: string }>();
  const orgLabel: string =
    {
      bloodbanks: t("orgTypeBloodbanks"),
      hospitals: t("orgTypeHospitals"),
      ambulances: t("orgTypeAmbulances"),
    }[type] ?? "";

  const [entries, setEntries] = useState<Entry[]>([]);
  const [query, setQuery] = useState(typeof q === "string" ? q : "");
  const [debouncedQuery, setDebouncedQuery] = useState((typeof q === "string" ? q : "").trim());
  const [loading, setLoading] = useState(true); // first page only
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [loadError, setLoadError] = useState(false); // first page failed
  const [moreError, setMoreError] = useState(false); // a later page failed
  const cursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  // Bumped on every fresh first-page request; a response from an older query /
  // filter / type can never be applied or appended.
  const epochRef = useRef(0);
  const lastKeyRef = useRef("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [reserveFor, setReserveFor] = useState<{
    _id: string;
    name: string;
  } | null>(null);
  const [openNow, setOpenNow] = useState(false);
  const [nearest, setNearest] = useState(false);
  const [pos, setPos] = useState<Coords | null>(null);
  const [geoTick, setGeoTick] = useState(0);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  // Blood banks: show only those with this blood group in stock (from a request's group,
  // or picked here).
  const [bloodGroup, setBloodGroup] = useState<string | null>(
    typeof group === "string" && BLOOD_GROUPS.includes(group) ? group : null,
  );
  // Hospitals: a service offered, or a type of bed free now.
  const [careFilter, setCareFilter] = useState<string | null>(null);
  // Organizations this person works for: their own branches offer "Manage inventory".
  const [myOrgIds, setMyOrgIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (guest || type !== "bloodbanks") return;
    let alive = true;
    workspaceApi
      .organizations()
      .then(
        (list) =>
          alive &&
          setMyOrgIds(
            new Set(
              list
                .filter((o) => o.permissions.includes("*") || o.permissions.includes("inventory.view"))
                .map((o) => o.id),
            ),
          ),
      )
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [guest, type]);

  // The phone's position, if the person allows it — powers the km on every card
  // and the "Nearest" chip. Denied/unavailable just means no distances.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) return;
        const p =
          (await Location.getLastKnownPositionAsync()) ??
          (await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }));
        if (alive && p)
          setPos({
            latitude: p.coords.latitude,
            longitude: p.coords.longitude,
          });
      } catch {
        // no position — distances stay hidden
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Search text is applied on the server after a short pause in typing.
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => clearTimeout(id);
  }, [query]);

  // Everything that changes WHICH listings the server returns. (Open now / Verified
  // are applied on the loaded rows below.)
  const queryParams = useMemo(
    () => ({
      ...(pos ? { lat: pos.latitude, lng: pos.longitude } : {}),
      ...(pos && nearest ? { sort: "nearest" as const } : {}),
      ...(debouncedQuery ? { search: debouncedQuery } : {}),
      ...(type === "bloodbanks" && bloodGroup ? { bloodGroup } : {}),
      ...(type === "hospitals" && careFilter ? careFilterParams(careFilter) : {}),
    }),
    [pos, nearest, debouncedQuery, bloodGroup, careFilter, type],
  );

  // First page: replaces the list (initial load, type / search / filter change, retry).
  const loadFirst = useCallback(() => {
    const epoch = ++epochRef.current;
    // When only the phone position arrived (distances get added) keep what is on
    // screen instead of flashing the skeleton again.
    const key = `${type}|${debouncedQuery}|${bloodGroup}|${careFilter}|${nearest}`;
    const soft = key === lastKeyRef.current;
    lastKeyRef.current = key;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setMoreError(false);
    setLoadError(false);
    if (!soft) {
      setLoading(true);
      setEntries([]);
      setTotal(null);
      setHasMore(false);
      hasMoreRef.current = false;
      cursorRef.current = null;
      setExpanded(null);
    }
    directoryApi
      .list(type, { ...queryParams, limit: DIRECTORY_PAGE_SIZE })
      .then((res) => {
        if (epoch !== epochRef.current) return;
        const page = (res.data.data ?? []) as Entry[];
        cursorRef.current = res.data.nextCursor ?? null;
        hasMoreRef.current = !!res.data.hasMore && !!res.data.nextCursor;
        setHasMore(hasMoreRef.current);
        setEntries(page);
        setTotal(typeof res.data.total === "number" ? res.data.total : page.length);
      })
      .catch(() => {
        if (epoch === epochRef.current) setLoadError(true);
      })
      .finally(() => {
        if (epoch === epochRef.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, queryParams]);

  useEffect(() => {
    loadFirst();
  }, [loadFirst]);

  // Next page: appended, de-duplicated by _id, one request at a time.
  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMoreRef.current || !cursorRef.current) return;
    const epoch = epochRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const res = await directoryApi.list(type, {
        ...queryParams,
        limit: DIRECTORY_PAGE_SIZE,
        cursor: cursorRef.current,
      });
      if (epoch !== epochRef.current) return;
      const page = (res.data.data ?? []) as Entry[];
      cursorRef.current = res.data.nextCursor ?? null;
      hasMoreRef.current = !!res.data.hasMore && !!res.data.nextCursor;
      setHasMore(hasMoreRef.current);
      setEntries((prev) => {
        const seen = new Set(prev.map((e) => e._id));
        return [...prev, ...page.filter((e) => !seen.has(e._id))];
      });
    } catch {
      if (epoch === epochRef.current) setMoreError(true);
    } finally {
      if (epoch === epochRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [type, queryParams]);

  // Listings saved without coordinates: look their address up on-device (a few
  // at a time) so they still get a real distance. Server-side distance wins
  // whenever it exists.
  useEffect(() => {
    if (!pos) return;
    const missing = entries
      .filter(
        (e) =>
          e.distanceKm == null &&
          !hasCoords(e.location) &&
          e.address &&
          !geocodeCache.has(e.address),
      )
      .slice(0, 12);
    if (missing.length === 0) return;
    let alive = true;
    (async () => {
      for (const e of missing) {
        try {
          const found = await Location.geocodeAsync(e.address);
          geocodeCache.set(
            e.address,
            found?.[0]
              ? { latitude: found[0].latitude, longitude: found[0].longitude }
              : null,
          );
        } catch {
          geocodeCache.set(e.address, null);
        }
        if (!alive) return;
      }
      if (alive) setGeoTick((n) => n + 1);
    })();
    return () => {
      alive = false;
    };
  }, [entries, pos]);

  // Entries with distance filled in from whichever source has it.
  const withDist = useMemo<Entry[]>(() => {
    if (!pos) return entries;
    return entries.map((e) => {
      if (e.distanceKm != null) return e;
      const own = hasCoords(e.location)
        ? e.location
        : geocodeCache.get(e.address);
      if (!own || own.latitude == null || own.longitude == null) return e;
      const km =
        Math.round(
          haversineKm(
            pos.latitude,
            pos.longitude,
            own.latitude,
            own.longitude,
          ) * 10,
        ) / 10;
      return { ...e, distanceKm: km };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, pos, geoTick]);

  const isOpen = (e: Entry) => {
    const s = getOpenStatus(e.timing, new Date(), e);
    return s?.kind === "always" || s?.kind === "open";
  };
  const openCount = useMemo(() => entries.filter(isOpen).length, [entries]);

  // Search and the O+ filter are applied by the server (so paging stays correct);
  // "Open now" / "Verified" narrow the rows loaded so far.
  const filtered = useMemo(() => {
    const list = withDist.filter((e) => {
      if (openNow && !isOpen(e)) return false;
      if (verifiedOnly && !e.isVerified) return false;
      return true;
    });
    return nearest
      ? [...list].sort(
          (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
        )
      : list;
  }, [withDist, openNow, verifiedOnly, nearest]);

  // "Open now" is evaluated on-device, so if it leaves the screen short keep pulling
  // pages (one at a time) until it fills or the end is reached.
  useEffect(() => {
    if (
      openNow &&
      hasMore &&
      !loading &&
      !loadingMore &&
      !moreError &&
      filtered.length < DIRECTORY_PAGE_SIZE
    ) {
      loadMore();
    }
  }, [openNow, hasMore, loading, loadingMore, moreError, filtered.length, loadMore]);

  const renderItem = useCallback(
    ({ item }: { item: Entry }) => (
      <EntryCard
        entry={item}
        type={type}
        open={expanded === item._id}
        onToggle={() =>
          setExpanded((prev) => (prev === item._id ? null : item._id))
        }
        isOwner={!guest && (type === "bloodbanks" ? !!item.organizationId && myOrgIds.has(item.organizationId) : user?.userId === item.user)}
        highlightGroup={bloodGroup}
        pos={pos}
        guest={guest}
        onLoginRequired={requireLogin}
        d={d}
        router={router}
        t={t}
        isRTL={isRTL}
        onReserve={(e) => setReserveFor({ _id: e._id, name: e.name })}
      />
    ),
    [type, expanded, user?.userId, d, router, t, isRTL, guest, requireLogin, myOrgIds, bloodGroup, pos],
  );

  // N = total listings matching the search (from the server). The open-now count is
  // only exact once every page is loaded, so it is shown only then.
  const listedTotal = total ?? entries.length;
  const subtitle = loading || loadError
    ? undefined
    : openCount > 0 && !hasMore
      ? t("dtListedOpen")
          .replace("{n}", String(listedTotal))
          .replace("{m}", String(openCount))
      : t("dtListed").replace("{n}", String(listedTotal));

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <View style={{ backgroundColor: d.canvas }}>
        <DetailHeader
          flat
          title={orgLabel}
          subtitle={subtitle}
          onBack={() => router.back()}
          right={
            <Pressable
              onPress={() =>
                Linking.openURL(
                  `https://maps.google.com/?q=${encodeURIComponent(orgLabel)}`,
                )
              }
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t("dtOpenMaps")}
            >
              <Icon name="map-outline" size="large" tone="primary" />
            </Pressable>
          }
        />
        <View
          style={{ paddingHorizontal: 16, paddingBottom: 14, paddingTop: 12 }}
        >
          <View
            style={[
              styles.searchRow,
              {
                flexDirection: isRTL ? "row-reverse" : "row",
                backgroundColor: d.canvasAlt,
              },
            ]}
          >
            <Icon symbol="search" size="medium" tone="secondary" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("searchPlaceholderTemplate").replace(
                "{type}",
                orgLabel.toLowerCase(),
              )}
              placeholderTextColor={d.muted}
              style={[
                styles.searchInput,
                { color: d.ink, textAlign: isRTL ? "right" : "left" },
                isRTL ? { marginRight: 12 } : { marginLeft: 12 },
              ]}
            />
            {!!query && (
              <Pressable
                onPress={() => setQuery("")}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Icon name="close-circle" size="medium" tone="secondary" />
              </Pressable>
            )}
          </View>
          <View
            style={[
              styles.filterRow,
              { flexDirection: isRTL ? "row-reverse" : "row" },
            ]}
          >
            <FilterChip
              d={d}
              label={t("dtOpenNow")}
              on={openNow}
              onPress={() => setOpenNow((v) => !v)}
            />
            <FilterChip
              d={d}
              label={t("dtVerified")}
              on={verifiedOnly}
              onPress={() => setVerifiedOnly((v) => !v)}
            />
            {!!pos && (
              <FilterChip
                d={d}
                label={t("dtNearest")}
                on={nearest}
                onPress={() => setNearest((v) => !v)}
              />
            )}
          </View>
          {type === "ambulances" && <AmbulanceRequestBanner signedIn={!guest} />}
          {type === "hospitals" && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.filterRow, { flexDirection: isRTL ? "row-reverse" : "row", marginTop: 8 }]}
            >
              {[null, ...CARE_FILTERS].map((f) => (
                <FilterChip key={f ?? "any"} d={d} label={f ? orgT(careFilterLabel(f) as OrgTextKey) : orgT("anyService")} on={careFilter === f} onPress={() => setCareFilter(f)} />
              ))}
            </ScrollView>
          )}
          {type === "bloodbanks" && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.filterRow, { flexDirection: isRTL ? "row-reverse" : "row", marginTop: 8 }]}
            >
              {[null, ...BLOOD_GROUPS].map((g) => (
                <FilterChip
                  key={g ?? "any"}
                  d={d}
                  label={g ? g.replace("-", "−") : t("dtAnyGroup")}
                  on={bloodGroup === g}
                  onPress={() => setBloodGroup(g)}
                />
              ))}
            </ScrollView>
          )}
        </View>
      </View>

      {loading ? (
        <View style={{ padding: 16 }}>
          <DirectoryCardSkeleton d={d} />
          <DirectoryCardSkeleton d={d} />
        </View>
      ) : loadError && entries.length === 0 ? (
        <View style={{ padding: 16 }}>
          <Card style={{ padding: 16, alignItems: "center" }}>
            <Text
              style={{
                ...textStyle("body"),
                color: d.text2,
                textAlign: "center",
                marginBottom: 12,
              }}
            >
              {t("couldntLoadDirectory")}
            </Text>
            <SmallButton
              label={t("retryLabel")}
              variant="outline"
              ink
              onPress={loadFirst}
            />
          </Card>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(e) => e._id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
          showsVerticalScrollIndicator={false}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={7}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator style={{ marginVertical: 16 }} color={d.teal} />
            ) : moreError ? (
              <View style={{ alignItems: "center", marginTop: 4 }}>
                <Text
                  style={{
                    ...textStyle("label", "regular"),
                    color: d.text2,
                    textAlign: "center",
                  }}
                >
                  {t("couldntLoadMoreDirectory")}
                </Text>
                <SmallButton
                  label={t("retryLabel")}
                  variant="outline"
                  ink
                  style={{ marginTop: 8 }}
                  onPress={loadMore}
                />
              </View>
            ) : null
          }
          ListEmptyComponent={
            hasMore ? (
              <ActivityIndicator style={{ marginVertical: 24 }} color={d.teal} />
            ) : (
            <Card style={{ padding: 16 }}>
              <Text
                style={{
                  ...textStyle("body"),
                  color: d.text2,
                  textAlign: isRTL ? "right" : "left",
                }}
              >
                {type === "bloodbanks" && bloodGroup ? t("dtNoGroupMatch").replace("{group}", bloodGroup) : t("noEntriesYet")}
              </Text>
            </Card>
            )
          }
        />
      )}
      <ReserveBloodModal
        bank={reserveFor}
        initialGroup={bloodGroup}
        onClose={() => setReserveFor(null)}
      />
    </View>
  );
}

// Signed-in route (/directory/[type]). A signed-out visitor who lands here via
// a deep link is sent to the Guest Directory equivalent instead.
export default function DirectoryList() {
  const { type, q } = useLocalSearchParams<{ type: OrgType; q?: string }>();
  return (
    <RequireAuth
      redirectTo={{
        pathname: "/guest/directory/[type]",
        params: { type, ...(q ? { q } : {}) },
      }}
    >
      <DirectoryListScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  searchRow: {
    height: 52,
    borderRadius: 12,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  searchInput: {
    flex: 1,
    height: "100%",
    ...inputStyle("bodyLarge", "regular"),
    padding: 0,
  },
  filterRow: { gap: 10, marginTop: 12, flexWrap: "wrap" },
  filterChip: {
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  cardShell: {
    marginBottom: 14,
    borderRadius: 22,
    borderWidth: 1,
    overflow: "hidden",
  },
  photo: { height: 140, margin: 0, justifyContent: "flex-end" },
  photoCaption: {
    position: "absolute",
    bottom: 12,
    ...textStyle("bodySmall", "medium", "mono"),
  },
  photoTop: {
    position: "absolute",
    top: 14,
    left: 14,
    right: 14,
    justifyContent: "space-between",
    alignItems: "center",
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  verifiedPill: {
    height: 40,
    borderRadius: 10,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  verifiedText: {
    ...textStyle("label", "semibold", "mono"),
  },

  body: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 6 },
  name: { ...textStyle("h3") },
  meta: { ...textStyle("bodyLarge", "regular") },

  stockHead: {
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    marginTop: 16,
    paddingTop: 14,
  },
  stockLabel: {
    ...textStyle("label", "medium", "mono"),
  },
  stockUpdated: { ...textStyle("body") },
  chips: { flexWrap: "wrap", gap: 8, marginTop: 10, marginBottom: 6 },
  chip: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  expanded: {
    marginHorizontal: 18,
    borderTopWidth: 1,
    paddingTop: 14,
    paddingBottom: 14,
    marginTop: 8,
  },
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  actions: { gap: 10 },
  actionBtn: {
    flex: 1,
    height: 56,
    borderRadius: BUTTON_RADIUS,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 6,
  },
  actionText: { ...textStyle("body", "semibold") },
  wideBtn: {
    height: 50,
    borderRadius: BUTTON_RADIUS,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
  },

  toggle: {
    marginHorizontal: 18,
    borderTopWidth: 1,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  toggleText: { ...textStyle("bodyLarge", "regular") },
});
