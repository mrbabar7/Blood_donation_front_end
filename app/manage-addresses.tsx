import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, ScrollView, StyleSheet, RefreshControl, BackHandler } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MapView, { Marker } from "react-native-maps";
import { useDesign } from "../src/theme/redesign";
import AppText from "../src/components/AppText";
import FadeUp from "../src/components/FadeUp";
import Icon from "../src/components/Icon";
import KeyboardFormView from "../src/components/KeyboardFormView";
import LifecycleButton from "../src/components/LifecycleButton";
import { DetailHeader, FormField } from "../src/components/DesignKit";
import AddressCard, { AddressCardSkeleton } from "../src/components/location/AddressCard";
import LocationFields from "../src/components/location/LocationFields";
import { addressApi, Address } from "../src/api/address";
import { apiError } from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import { useFeatureFlag } from "../src/context/FeatureFlagContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useLocationForm } from "../src/hooks/useLocationForm";
import { findTypedPlace } from "../src/location/device";
import { BLANK, placeErrors, type PlaceValue } from "../src/location/form";
import { isUnreadableAddress, type LatLng } from "../src/location/resolve";

const PAKISTAN = { latitude: 30.3753, longitude: 69.3451, latitudeDelta: 8, longitudeDelta: 8 };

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

const placeOf = (a: Address): PlaceValue => ({
  province: a.province,
  city: a.city,
  addressLine: a.addressLine,
  coords: a.coords?.latitude != null && a.coords.longitude != null ? { latitude: a.coords.latitude, longitude: a.coords.longitude } : null,
  source: a.source ?? null,
});

export default function ManageAddresses() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  // `openForm`: starts on a new address. `back`: opened from a request, which gets the person
  // back as soon as the address is saved.
  const params = useLocalSearchParams<{ openForm?: string; back?: string }>();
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

  // The form: who to call, and the place
  const [contact, setContact] = useState({ fullName: user?.name ?? "", phone: "" });
  const place = useLocationForm();
  const editing = editingId ? addresses.find((a) => a._id === editingId) : undefined;
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false); // problems are marked after the first try to save

  // Opened straight on a new address: the person's name can arrive after the form does
  const ownName = user?.name ?? "";
  useEffect(() => {
    if (ownName) setContact((c) => (c.fullName || c.phone ? c : { ...c, fullName: ownName }));
  }, [ownName]);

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

  const openForm = (a?: Address) => {
    setEditingId(a?._id ?? null);
    setContact({ fullName: a?.fullName ?? user?.name ?? "", phone: a?.phone ?? "" });
    place.reset(a ? placeOf(a) : BLANK);
    setSubmitted(false);
    setMode("form");
  };

  const closeForm = useCallback(() => {
    if (params.back === "1" && router.canGoBack()) return router.back();
    place.cancel(); // a position still being looked for is no longer wanted
    setMode("list");
    setEditingId(null);
    setSubmitted(false);
  }, [params.back, place.cancel, router]);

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
      closeForm();
      return true;
    });
    return () => sub.remove();
  }, [mode, closeForm]);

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

  const errors = placeErrors(place.value, place.regions, { withLine: true, saved: editing, unreadable: isUnreadableAddress });
  const missing = { fullName: !contact.fullName.trim(), phone: !contact.phone.trim() };
  const invalid = Object.keys(errors).length > 0 || missing.fullName || missing.phone;

  const submitForm = async () => {
    setSubmitted(true);
    if (invalid || place.busy) return;
    setSaving(true);
    try {
      const { province, city, addressLine, coords, source } = place.value;
      const payload = {
        ...contact,
        province,
        city,
        addressLine: addressLine.trim(),
        // The place on the map, for the distance on request cards. Typed addresses are looked up.
        coords: coords ?? (await findTypedPlace(place.value, place.regions)),
        source: source ?? undefined,
      };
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

      closeForm();
    } catch (err: any) {
      alert(t("couldntSaveAddress"), apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const align = isRTL ? "right" : "left";
  const card = { backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 20, padding: 14, gap: 12 } as const;
  const title = (text: string) => (
    <AppText accessibilityRole="header" variant="h4" weight="bold" style={{ color: d.ink, textAlign: align }}>{text}</AppText>
  );

  // ---------------------------------------------------------------- Add / edit form
  if (mode === "form") {
    const required = (gone: boolean) => (submitted && gone ? t("reqRequiredWord") : undefined);
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={editingId ? t("editAddressTitle") : t("addAddressTitle")} onBack={closeForm} />
        <KeyboardFormView
          style={{ flex: 1, backgroundColor: d.canvasAlt }}
          contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={card}>
            {title(t("addrWhere"))}
            <LocationFields form={place} errors={submitted ? errors : undefined} title={null} preview>
              {mapPickerEnabled ? <PinMap pin={place.value.coords} disabled={place.busy || saving} onPick={place.usePoint} /> : null}
            </LocationFields>
          </View>
          <View style={card}>
            {title(t("addrContact"))}
            <FormField
              label={t("fullNameLabel")}
              value={contact.fullName}
              onChangeText={(fullName) => setContact((c) => ({ ...c, fullName }))}
              placeholder={t("addressNamePlaceholder")}
              error={required(missing.fullName)}
            />
            <FormField
              label={t("phoneNumberLabel")}
              value={contact.phone}
              onChangeText={(phone) => setContact((c) => ({ ...c, phone }))}
              keyboardType="phone-pad"
              placeholder="03XX XXXXXXX"
              error={required(missing.phone)}
            />
          </View>
        </KeyboardFormView>
        {/* Save stays in reach while the form grows */}
        <View style={{ backgroundColor: d.surface, borderTopWidth: 1, borderTopColor: d.border, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 + insets.bottom, gap: 8 }}>
          {submitted && invalid ? (
            <AppText testID="addr-fix" accessibilityLiveRegion="polite" variant="bodySmall" weight="semibold" style={{ color: d.red, textAlign: align }}>{t("addrFixFields")}</AppText>
          ) : null}
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
            <LifecycleButton testID="addr-cancel" label={t("cancel")} disabled={saving} onPress={closeForm} style={{ flex: 1, minHeight: 50 }} />
            <LifecycleButton testID="addr-save" kind="primary" label={editingId ? t("addrUpdate") : t("saveAddressAction")} busy={saving} disabled={place.busy} onPress={submitForm} style={{ flex: 2, minHeight: 50 }} />
          </View>
        </View>
      </View>
    );
  }

  // ---------------------------------------------------------------- My Addresses list
  const message = (icon: React.ReactNode, head: string, sub: string | null, action: React.ReactNode) => (
    <View style={{ ...card, alignItems: "center", paddingVertical: 28, paddingHorizontal: 20, gap: 10 }}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: d.tealTint, alignItems: "center", justifyContent: "center" }}>{icon}</View>
      <AppText variant="h4" weight="bold" style={{ color: d.ink, textAlign: "center" }}>{head}</AppText>
      {sub ? <AppText variant="body" style={{ color: d.text2, textAlign: "center" }}>{sub}</AppText> : null}
      {action}
    </View>
  );
  const retry = () => {
    setLoading(true);
    loadAddresses().finally(() => setLoading(false));
  };
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("myAddressesTitle")} onBack={goBack} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 48 + insets.bottom, gap: 12 }}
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
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={d.teal} colors={[d.teal]} />}
      >
        {loading ? (
          <>
            <AddressCardSkeleton />
            <AddressCardSkeleton />
          </>
        ) : addresses.length === 0 && loadError ? (
          message(<Icon symbol="error" size={26} color={d.red} />, t("couldntLoadAddresses"), null, <LifecycleButton testID="addr-retry" label={t("retryLabel")} onPress={retry} style={{ minWidth: 140 }} />)
        ) : addresses.length === 0 ? (
          message(
            <Icon symbol="locationOn" size={26} color={d.teal} />,
            t("noAddressesYet"),
            t("noAddressesYetSub"),
            <LifecycleButton testID="addr-add" kind="primary" label={t("addAddressAction")} onPress={() => openForm()} style={{ alignSelf: "stretch", minHeight: 50 }} />,
          )
        ) : (
          <>
            <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("addrIntro")}</AppText>
            {addresses.map((a, i) => (
              <FadeUp key={a._id} delay={Math.min(i, 4) * 50}>
                <AddressCard
                  address={a}
                  names={place}
                  busy={busyId === a._id}
                  disabled={!!busyId}
                  onMakePrimary={() => setPrimary(a)}
                  onEdit={() => openForm(a)}
                  onDelete={() => removeAddress(a)}
                />
              </FadeUp>
            ))}
            {loadingMore ? (
              <AddressCardSkeleton />
            ) : moreError ? (
              <View style={{ alignItems: "center", gap: 8 }}>
                <AppText variant="label" weight="regular" style={{ color: d.text2, textAlign: "center" }}>{t("couldntLoadMoreAddresses")}</AppText>
                <LifecycleButton label={t("retryLabel")} onPress={loadMore} style={{ minWidth: 140 }} />
              </View>
            ) : null}
            <LifecycleButton testID="addr-add" kind="primary" label={t("addrUseNew")} disabled={!!busyId} onPress={() => openForm()} style={{ minHeight: 50, marginTop: 4 }} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** The map in the form: a tap fills in the address of that spot. */
function PinMap({ pin, disabled, onPick }: { pin: LatLng | null; disabled: boolean; onPick: (at: LatLng) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const map = useRef<MapView>(null);
  const start = useRef(pin ? { ...pin, latitudeDelta: 0.02, longitudeDelta: 0.02 } : PAKISTAN).current;
  useEffect(() => {
    if (pin) map.current?.animateToRegion({ ...pin, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 400);
  }, [pin?.latitude, pin?.longitude]);
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label" weight="semibold" style={{ color: d.ink, textAlign: align }}>{t("addrOnMap")}</AppText>
      <View style={[styles.map, { borderColor: d.border }]}>
        <MapView ref={map} style={{ flex: 1 }} initialRegion={start} onPress={(e) => !disabled && onPick(e.nativeEvent.coordinate)}>
          {pin ? <Marker coordinate={pin} /> : null}
        </MapView>
      </View>
      <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{t("addrOnMapHint")}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { borderRadius: 16, overflow: "hidden", height: 180, borderWidth: 1 },
});
