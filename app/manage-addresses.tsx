import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  RefreshControl,
  BackHandler,
  ActivityIndicator,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import MapView, { Marker, MapPressEvent } from "react-native-maps";
import * as Location from "expo-location";
import { useDesign } from "../src/theme/redesign";
import { radii } from "../src/theme/tokens";
import Dropdown from "../src/components/Dropdown";
import KeyboardFormView from "../src/components/KeyboardFormView";
import Skeleton from "../src/components/Skeleton";
import {
  Card as DCard,
  DetailHeader,
  Divider,
  FormField,
  LargeButton,
  SectionLabel,
  SmallButton,
  StatusPill,
} from "../src/components/DesignKit";
import { addressApi, Address, AddressInput } from "../src/api/address";
import { miscApi } from "../src/api/misc";
import { apiError } from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import { useFeatureFlag } from "../src/context/FeatureFlagContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import {
  pakistanLocations as fallbackLocations,
  provinces as fallbackProvinces,
} from "../src/data/pakistanLocations";
import { resolveAreaFromCoords } from "../src/utils/geo";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";

const EMPTY_FORM: AddressInput = {
  fullName: "",
  phone: "",
  province: "",
  city: "",
  addressLine: "",
};

// Addresses are fetched 10 at a time (server-side cursor pagination).
const ADDRESS_PAGE_SIZE = 10;

// Same order the backend uses: primary first, newest first, _id as tie-breaker.
const compareAddresses = (a: Address, b: Address) => {
  if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
  const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
  const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
  if (ta !== tb) return tb - ta;
  return a._id < b._id ? 1 : a._id > b._id ? -1 : 0;
};

// Merges incoming records into the list by stable _id (incoming wins), then sorts.
const mergeAddresses = (prev: Address[], incoming: Address[]) => {
  const map = new Map<string, Address>();
  prev.forEach((a) => map.set(a._id, a));
  incoming.forEach((a) => map.set(a._id, a));
  return Array.from(map.values()).sort(compareAddresses);
};

// Skeleton stand-in for the address list while it loads — mirrors the real
// rows (icon tile, three text lines, action row) so the loading state doesn't
// jump around once real data arrives.
function AddressListSkeleton() {
  return (
    <DCard style={{ overflow: "hidden" }}>
      {[0, 1].map((i) => (
        <View key={i}>
          {i > 0 && <Divider />}
          <View style={styles.rowPad}>
            <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
              <Skeleton width={40} height={40} radius={20} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Skeleton width={130} height={16} style={{ marginBottom: 8 }} />
                <Skeleton width="50%" height={12} style={{ marginBottom: 8 }} />
                <Skeleton width="85%" height={12} />
              </View>
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginTop: 12,
                marginLeft: 52,
              }}
            >
              <Skeleton width={112} height={36} radius={radii.md} />
              <View style={{ flex: 1 }} />
              <Skeleton
                width={36}
                height={36}
                radius={radii.md}
                style={{ marginRight: 8 }}
              />
              <Skeleton width={36} height={36} radius={radii.md} />
            </View>
          </View>
        </View>
      ))}
    </DCard>
  );
}

// One saved address. All rows of the list share a single bordered surface
// (same grouped-list pattern as the donor rows on Seeker Home), separated by
// dividers. Edit / Delete use the bordered 36px icon-button convention —
// Delete in the danger-outline colours used elsewhere for destructive actions.
function AddressRow({
  address,
  t,
  isRTL,
  busy,
  onSetPrimary,
  onEdit,
  onDelete,
}: {
  address: Address;
  t: (k: any) => string;
  isRTL: boolean;
  busy: boolean;
  onSetPrimary: (a: Address) => void;
  onEdit: (a: Address) => void;
  onDelete: (a: Address) => void;
}) {
  const d = useDesign();
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const dangerBorder = d.dark ? d.red + "66" : "#F1CFCB";

  return (
    <View style={[styles.rowPad, { opacity: busy ? 0.6 : 1 }]}>
      <View style={{ flexDirection: rowDir, alignItems: "flex-start" }}>
        <View
          style={[
            styles.pinTile,
            { backgroundColor: d.tealTint, borderColor: d.border },
          ]}
        >
          <Icon symbol="g_F14D" size="medium" tone="active" />
        </View>
        <View
          style={[
            { flex: 1 },
            isRTL ? { marginRight: 12 } : { marginLeft: 12 },
          ]}
        >
          <View style={{ flexDirection: rowDir, alignItems: "center" }}>
            <Text
              numberOfLines={1}
              style={[
                styles.name,
                { color: d.ink, textAlign: align, flex: 1 },
                isRTL ? { marginLeft: 8 } : { marginRight: 8 },
              ]}
            >
              {address.fullName}
            </Text>
            {address.isPrimary && (
              <StatusPill kind="ok" icon="check" label={t("primaryLabel")} />
            )}
          </View>
          <Text style={[styles.phone, { color: d.text2, textAlign: align }]}>
            {address.phone}
          </Text>
          <Text style={[styles.line, { color: d.text2, textAlign: align }]}>
            {address.addressLine}, {address.city}, {address.province}
          </Text>
        </View>
      </View>

      <View
        style={[
          { flexDirection: rowDir, alignItems: "center", marginTop: 12 },
          isRTL ? { marginRight: 52 } : { marginLeft: 52 },
        ]}
      >
        {!address.isPrimary && (
          <SmallButton
            label={t("setAsPrimaryAction")}
            variant="outline"
            ink
            disabled={busy}
            onPress={() => onSetPrimary(address)}
          />
        )}
        <View style={{ flex: 1 }} />
        <Pressable
          disabled={busy}
          onPress={() => onEdit(address)}
          accessibilityRole="button"
          accessibilityLabel={t("editAddressTitle")}
          style={({ pressed }) => [
            styles.iconBtn,
            { borderColor: d.border, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Icon name="create-outline" size="small" tone="primary" />
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={() => onDelete(address)}
          accessibilityRole="button"
          accessibilityLabel={t("delete")}
          style={({ pressed }) => [
            styles.iconBtn,
            { borderColor: dangerBorder, opacity: pressed ? 0.7 : 1 },
            isRTL ? { marginRight: 8 } : { marginLeft: 8 },
          ]}
        >
          <Icon name="trash-outline" size="small" color={d.red} />
        </Pressable>
      </View>
    </View>
  );
}

export default function ManageAddresses() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ openForm?: string }>();
  const mapPickerEnabled = useFeatureFlag("map_location_picker");

  const [mode, setMode] = useState<"list" | "form">(
    params.openForm === "1" ? "form" : "list",
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Pagination state — separate from the initial load so the footer loader never
  // replaces (or re-skeletonizes) rows that are already on screen.
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState(false); // first page failed
  const [moreError, setMoreError] = useState(false); // a later page failed
  const cursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  // Bumped whenever the list is replaced (first page / pull-to-refresh) so a late
  // "load more" response from before that can't be appended to the new list.
  const epochRef = useRef(0);
  const viewportH = useRef(0);
  const contentH = useRef(0);
  const addressesRef = useRef<Address[]>([]);
  addressesRef.current = addresses;

  // Region list — same backend-driven list + bundled fallback pattern used
  // on the Home notify flow / SeekerDashboard.tsx.
  const [locations, setLocations] =
    useState<Record<string, string[]>>(fallbackLocations);
  const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);

  // Form state
  const [form, setForm] = useState<AddressInput>({
    ...EMPTY_FORM,
    fullName: user?.name ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false); // inline "Required" hints appear after the first Save attempt
  const [pin, setPin] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [region, setRegion] = useState({
    latitude: 30.3753,
    longitude: 69.3451,
    latitudeDelta: 8,
    longitudeDelta: 8,
  }); // Pakistan-wide default, same as the Home notify flow
  const [locatingSelf, setLocatingSelf] = useState(false);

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

  // First page: replaces the list (initial load, pull-to-refresh, retry).
  const loadAddresses = useCallback(async () => {
    const epoch = ++epochRef.current;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setMoreError(false);
    try {
      const res = await addressApi.listPage({ limit: ADDRESS_PAGE_SIZE });
      if (epoch !== epochRef.current) return;
      const page = res.data.data ?? [];
      cursorRef.current = res.data.nextCursor ?? null;
      hasMoreRef.current = !!res.data.hasMore && !!res.data.nextCursor;
      setHasMore(hasMoreRef.current);
      setAddresses(page);
      setLoadError(false);
    } catch (err: any) {
      if (epoch !== epochRef.current) return;
      setLoadError(true);
      alert(t("couldntLoadAddresses"), apiError(err).message);
    }
  }, [t]);

  // Later pages: appended, de-duplicated by _id, one request at a time.
  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMoreRef.current || !cursorRef.current) return;
    const epoch = epochRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const res = await addressApi.listPage({
        limit: ADDRESS_PAGE_SIZE,
        cursor: cursorRef.current,
      });
      if (epoch !== epochRef.current) return;
      cursorRef.current = res.data.nextCursor ?? null;
      hasMoreRef.current = !!res.data.hasMore && !!res.data.nextCursor;
      setHasMore(hasMoreRef.current);
      setAddresses((prev) => mergeAddresses(prev, res.data.data ?? []));
    } catch {
      if (epoch === epochRef.current) setMoreError(true);
    } finally {
      if (epoch === epochRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    loadAddresses().finally(() => setLoading(false));
  }, [loadAddresses]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAddresses();
    setRefreshing(false);
  };

  // A short list may not fill the screen, so no scroll event would ever fire —
  // keep pulling pages until it does (or there is nothing left).
  const fillIfShort = useCallback(() => {
    if (
      hasMoreRef.current &&
      !loadingMoreRef.current &&
      viewportH.current > 0 &&
      contentH.current > 0 &&
      contentH.current < viewportH.current + 120
    ) {
      loadMore();
    }
  }, [loadMore]);

  const onScroll = (e: any) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (contentSize.height - (layoutMeasurement.height + contentOffset.y) < 400) {
      if (!moreError) loadMore();
    }
  };

  const startAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, fullName: user?.name ?? "" });
    setPin(null);
    setSubmitted(false);
    setMode("form");
  };

  const startEdit = (a: Address) => {
    setEditingId(a._id);
    setForm({
      fullName: a.fullName,
      phone: a.phone,
      province: a.province,
      city: a.city,
      addressLine: a.addressLine,
    });
    const at = a.coords;
    const saved = at && at.latitude != null && at.longitude != null ? { latitude: at.latitude, longitude: at.longitude } : null;
    setPin(saved);
    if (saved) setRegion({ ...saved, latitudeDelta: 0.02, longitudeDelta: 0.02 });
    setSubmitted(false);
    setMode("form");
  };

  const backToList = () => {
    setMode("list");
    setEditingId(null);
    setSubmitted(false);
  };

  // List header: back to wherever the person came from (Seeker Home, the
  // Home notify flow, the Profile menu...), falling back to Home when the
  // screen was opened with no history (e.g. a deep link). Same pattern as
  // guided-search.tsx.
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/(tabs)/home");

  // Form header: back arrow -> My Addresses. The Android hardware back button
  // follows the same rule so both ways of going back behave identically.
  useEffect(() => {
    if (mode !== "form") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      backToList();
      return true;
    });
    return () => sub.remove();
  }, [mode]);

  const setPrimary = async (a: Address) => {
    setBusyId(a._id);
    try {
      const res = await addressApi.setPrimary(a._id);
      // Reconcile locally: exactly one primary, no refetch of the whole list.
      const updated = res.data.data ?? { ...a, isPrimary: true };
      setAddresses((prev) =>
        mergeAddresses(
          prev.map((x) => ({ ...x, isPrimary: false })),
          [{ ...updated, isPrimary: true }],
        ),
      );
    } catch (err: any) {
      alert(t("couldntUpdateAddress"), apiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const removeAddress = (a: Address) => {
    alert(t("deleteAddressTitle"), t("deleteAddressConfirm"), [
      { text: t("cancelLabel"), style: "cancel" },
      {
        text: t("delete"),
        style: "destructive",
        onPress: async () => {
          setBusyId(a._id);
          try {
            await addressApi.remove(a._id);
            // Reconcile locally. The backend promotes the newest remaining address
            // when the primary is deleted — mirror that for the loaded rows.
            const remaining = addressesRef.current.filter((x) => x._id !== a._id);
            if (a.isPrimary && remaining.length > 0) {
              const next = [...remaining].sort(compareAddresses)[0];
              setAddresses(
                mergeAddresses(
                  remaining.filter((x) => x._id !== next._id),
                  [{ ...next, isPrimary: true }],
                ),
              );
            } else {
              setAddresses(remaining);
            }
            if (remaining.length === 0 && hasMoreRef.current) {
              // Everything loaded is gone but more exist on the server.
              loadAddresses();
            } else {
              setTimeout(fillIfShort, 0);
            }
          } catch (err: any) {
            alert(t("couldntDeleteAddress"), apiError(err).message);
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  // Map-assisted autofill: tapping the map (or
  // "use my location") reverse-geocodes the pin and — only for blanks, never
  // overwriting what's already typed — fills province, city and addressLine.
  const onMapPress = async (e: MapPressEvent) => {
    const coords = e.nativeEvent.coordinate;
    setPin(coords);
    try {
      const { province: resolvedProvince, city: resolvedCity } =
        await resolveAreaFromCoords(
          coords.latitude,
          coords.longitude,
          provinceList,
          locations,
        );
      setForm((prev) => {
        const next = { ...prev };
        if (!prev.province && resolvedProvince)
          next.province = resolvedProvince;
        if (!prev.city && resolvedCity) next.city = resolvedCity;
        return next;
      });
      const [place] = await Location.reverseGeocodeAsync(coords);
      const guessedAddress = place
        ? [place.name, place.street, place.district].filter(Boolean).join(", ")
        : "";
      if (guessedAddress) {
        setForm((prev) =>
          prev.addressLine ? prev : { ...prev, addressLine: guessedAddress },
        );
      }
    } catch {
      // Geocoding is a convenience only — the pin itself still helps visually either way.
    }
  };

  const useMyLocation = async () => {
    setLocatingSelf(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted")
        return alert(t("permissionNeededTitle"), t("locationAccessPinDesc"));
      const pos = await Location.getCurrentPositionAsync({});
      const coords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setPin(coords);
      setRegion({ ...coords, latitudeDelta: 0.02, longitudeDelta: 0.02 });
      onMapPress({ nativeEvent: { coordinate: coords } } as MapPressEvent);
    } catch {
      alert(t("couldntGetLocationTitle"), t("tryTappingMapInstead"));
    } finally {
      setLocatingSelf(false);
    }
  };

  // The place on the map, for the distance shown on request cards: the pin, or the place
  // the phone finds for the typed address. A pin saved with another text no longer counts.
  // It never asks for a permission and never blocks saving.
  const placeFor = async () => {
    const old = editingId ? addressesRef.current.find((x) => x._id === editingId) : null;
    const typed = `${form.addressLine}, ${form.city}, ${form.province}`;
    const stale = !!old?.coords && pin?.latitude === old.coords.latitude && typed !== `${old.addressLine}, ${old.city}, ${old.province}`;
    if (pin && !stale) return pin;
    const lookup = async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== "granted") return null;
      const [found] = await Location.geocodeAsync(`${typed}, Pakistan`);
      return found ? { latitude: found.latitude, longitude: found.longitude } : null;
    };
    return Promise.race([lookup().catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), 4000))]);
  };

  const submitForm = async () => {
    setSubmitted(true);
    const { fullName, phone, province, city, addressLine } = form;
    if (
      !fullName.trim() ||
      !phone.trim() ||
      !province ||
      !city ||
      !addressLine.trim()
    ) {
      return alert(t("missingInfoTitle"), t("fillAllAddressFields"));
    }
    setSaving(true);
    try {
      const payload = { ...form, coords: await placeFor() };
      if (editingId) {
        const res = await addressApi.update(editingId, payload);
        const saved = res.data.data;
        if (saved) {
          setAddresses((prev) =>
            mergeAddresses(
              prev.filter((x) => x._id !== saved._id),
              [saved],
            ),
          );
        } else {
          await loadAddresses();
        }
      } else {
        const res = await addressApi.add(payload);
        const created = res.data.data;
        if (created) {
          // A new address is always primary: demote the loaded rows, put it on top.
          setAddresses((prev) =>
            mergeAddresses(
              prev.map((x) => ({ ...x, isPrimary: false })),
              [{ ...created, isPrimary: true }],
            ),
          );
        } else {
          await loadAddresses();
        }
      }

      backToList();
    } catch (err: any) {
      alert(t("couldntSaveAddress"), apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const align = isRTL ? "right" : "left";
  const stripPin = (label: string) => label.replace(/^📍\s*/u, "");
  const requiredHint = (value: string) =>
    submitted && !value.trim() ? t("reqRequiredWord") : undefined;

  // Same label style as FormField so the pickers line up with the text inputs.
  const pickerLabel = (text: string) => (
    <Text
      style={{
        ...textStyle("label", "semibold"),
        color: d.ink,
        marginBottom: 5,
        textAlign: align,
      }}
    >
      {text}
    </Text>
  );
  const pickerError = (value: string) =>
    submitted && !value ? (
      <Text
        style={{
          ...textStyle("bodySmall"),
          color: d.red,
          marginTop: 4,
          textAlign: align,
        }}
      >
        {t("reqRequiredWord")}
      </Text>
    ) : null;

  // ---------------------------------------------------------------- Add / edit form
  if (mode === "form") {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader
          title={editingId ? t("editAddressTitle") : t("addAddressTitle")}
          onBack={backToList}
        />
        <KeyboardFormView
          style={{ flex: 1, backgroundColor: d.canvasAlt }}
          contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        >
          <DCard style={{ padding: 15 }}>
            <View style={styles.field}>
              <FormField
                label={t("fullNameLabel")}
                value={form.fullName}
                onChangeText={(v) => setForm((f) => ({ ...f, fullName: v }))}
                placeholder={t("addressNamePlaceholder")}
                error={requiredHint(form.fullName)}
              />
            </View>
            <View style={styles.field}>
              <FormField
                label={t("phoneNumberLabel")}
                value={form.phone}
                onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))}
                keyboardType="phone-pad"
                placeholder="03XX XXXXXXX"
                error={requiredHint(form.phone)}
              />
            </View>
            <View style={styles.field}>
              {pickerLabel(t("provinceLabel"))}
              <Dropdown
                compact
                label={t("provinceLabel")}
                value={form.province || null}
                options={provinceList}
                onSelect={(v) =>
                  setForm((f) => ({ ...f, province: v, city: "" }))
                }
              />
              {pickerError(form.province)}
            </View>
            <View style={styles.field}>
              {pickerLabel(t("cityLabel"))}
              <Dropdown
                compact
                label={t("cityLabel")}
                value={form.city || null}
                options={form.province ? (locations[form.province] ?? []) : []}
                onSelect={(v) => setForm((f) => ({ ...f, city: v }))}
                disabled={!form.province}
              />
              {pickerError(form.city)}
            </View>
            <FormField
              label={t("addressLineLabel")}
              value={form.addressLine}
              onChangeText={(v) => setForm((f) => ({ ...f, addressLine: v }))}
              placeholder={t("addressLinePlaceholder")}
              error={requiredHint(form.addressLine)}
            />
          </DCard>

          {mapPickerEnabled && (
            <DCard style={{ padding: 15, marginTop: 15 }}>
              <SectionLabel>{t("pinExactLocation")}</SectionLabel>
              <View style={[styles.mapWrap, { borderColor: d.border }]}>
                <MapView
                  style={{ flex: 1 }}
                  region={region}
                  onPress={onMapPress}
                  onRegionChangeComplete={setRegion}
                >
                  {pin && <Marker coordinate={pin} />}
                </MapView>
              </View>
              <LargeButton
                variant="outline"
                height={48}
                label={
                  locatingSelf
                    ? t("locatingEllipsis")
                    : stripPin(t("useMyCurrentLocation"))
                }
                onPress={useMyLocation}
                disabled={locatingSelf}
                icon={
                  locatingSelf ? (
                    <ActivityIndicator color={d.ink} />
                  ) : (
                    <Icon name="locate-outline" size="medium" tone="primary" />
                  )
                }
                style={{ marginTop: 12 }}
              />
              {!!pin && !locatingSelf && (
                <View
                  style={{
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "flex-start",
                    marginTop: 10,
                  }}
                >
                  <Icon
                    symbol="checkCircle"
                    size={16}
                    color={d.okIcon}
                  />
                  <Text
                    style={{
                      flex: 1,
                      ...textStyle("bodySmall", "medium"),
                      color: d.okText,
                      textAlign: align,
                      marginHorizontal: 7,
                    }}
                  >
                    {stripPin(t("pinSetMoveIt"))}
                  </Text>
                </View>
              )}
            </DCard>
          )}

          <LargeButton
            label={editingId ? t("saveChanges") : t("saveAddressAction")}
            onPress={submitForm}
            disabled={saving}
            icon={saving ? <ActivityIndicator color="#FFFFFF" /> : undefined}
            style={{ marginTop: 20 }}
          />
          <LargeButton
            label={t("cancel")}
            variant="outline"
            onPress={backToList}
            disabled={saving}
            style={{ marginTop: 10 }}
          />
        </KeyboardFormView>
      </View>
    );
  }

  // ---------------------------------------------------------------- My Addresses list
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("myAddressesTitle")} onBack={goBack} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={200}
        onLayout={(e) => {
          viewportH.current = e.nativeEvent.layout.height;
          fillIfShort();
        }}
        onContentSizeChange={(_w, h) => {
          contentH.current = h;
          fillIfShort();
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={d.teal}
            colors={[d.teal]}
          />
        }
      >
        <LargeButton
          label={t("addAddressAction")}
          onPress={startAdd}
          icon={<Icon symbol="add" size="medium" tone="white" />}
          style={{ marginBottom: 20 }}
        />

        {loading ? (
          <AddressListSkeleton />
        ) : addresses.length === 0 && loadError ? (
          <DCard
            style={{
              alignItems: "center",
              paddingVertical: 28,
              paddingHorizontal: 20,
            }}
          >
            <Text
              style={{
                ...textStyle("button"),
                color: d.ink,
                textAlign: "center",
                marginBottom: 12,
              }}
            >
              {t("couldntLoadAddresses")}
            </Text>
            <SmallButton
              label={t("retryLabel")}
              variant="outline"
              ink
              onPress={() => {
                setLoading(true);
                loadAddresses().finally(() => setLoading(false));
              }}
            />
          </DCard>
        ) : addresses.length === 0 ? (
          <DCard
            style={{
              alignItems: "center",
              paddingVertical: 28,
              paddingHorizontal: 20,
            }}
          >
            <View
              style={[
                styles.pinTile,
                {
                  backgroundColor: d.tealTint,
                  borderColor: d.border,
                  marginBottom: 12,
                },
              ]}
            >
              <Icon symbol="g_F14D" size="medium" tone="active" />
            </View>
            <Text
              style={{
                ...textStyle("button"),
                color: d.ink,
                textAlign: "center",
                marginBottom: 4,
              }}
            >
              {t("noAddressesYet")}
            </Text>
            <Text
              style={{
                ...textStyle("label", "regular"),
                color: d.text2,
                textAlign: "center",
              }}
            >
              {t("noAddressesYetSub")}
            </Text>
          </DCard>
        ) : (
          <>
            <SectionLabel style={{ marginBottom: 8 }}>
              {t("savedAddressesLabel")}
            </SectionLabel>
            <DCard style={{ overflow: "hidden" }}>
              {addresses.map((a, i) => (
                <View key={a._id}>
                  {i > 0 && <Divider />}
                  <AddressRow
                    address={a}
                    t={t}
                    isRTL={isRTL}
                    busy={busyId === a._id}
                    onSetPrimary={setPrimary}
                    onEdit={startEdit}
                    onDelete={removeAddress}
                  />
                </View>
              ))}
            </DCard>
            {loadingMore ? (
              <ActivityIndicator style={{ marginVertical: 16 }} color={d.teal} />
            ) : moreError ? (
              <View style={{ alignItems: "center", marginTop: 12 }}>
                <Text
                  style={{
                    ...textStyle("label", "regular"),
                    color: d.text2,
                    textAlign: "center",
                  }}
                >
                  {t("couldntLoadMoreAddresses")}
                </Text>
                <SmallButton
                  label={t("retryLabel")}
                  variant="outline"
                  ink
                  style={{ marginTop: 8 }}
                  onPress={loadMore}
                />
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  rowPad: { paddingHorizontal: 14, paddingVertical: 14 },
  pinTile: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { ...textStyle("button") },
  phone: { ...textStyle("label", "regular", "mono"), marginTop: 2 },
  line: { ...textStyle("label", "regular"), marginTop: 4 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  field: { marginBottom: 14 },
  mapWrap: {
    borderRadius: 16,
    overflow: "hidden",
    height: 180,
    marginTop: 10,
    borderWidth: 1,
  },
});
