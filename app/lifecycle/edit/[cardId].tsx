// RL-77 "Edit notes and location": after sending, the seeker can change only the
// request's notes and its location (one of their saved addresses). The blood group
// and everything else stay as sent (Q-DISC-4). The change applies to the whole
// request and reaches its open cards; it is sent with the request version the
// seeker saw, so an edit made on another device is never overwritten.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { TextInput, View } from "react-native";
import KeyboardFormView from "../../../src/components/KeyboardFormView";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../../src/components/AuthKit";
import AppText from "../../../src/components/AppText";
import AppButton from "../../../src/components/AppButton";
import LifecycleButton from "../../../src/components/LifecycleButton";
import AddressCard, { AddressCardSkeleton } from "../../../src/components/location/AddressCard";
import AddressPreview from "../../../src/components/location/AddressPreview";
import LifecycleMessage from "../../../src/components/LifecycleMessage";
import Skeleton, { SkeletonGroup } from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { useLanguage } from "../../../src/context/LanguageContext";
import { useAlert } from "../../../src/context/AlertContext";
import type { TranslationKey } from "../../../src/i18n/translations";
import { addressApi, type Address } from "../../../src/api/address";
import { apiError } from "../../../src/api/client";
import { lifecycleRefusal, requestsV2Api } from "../../../src/api/requests";
import { useRegions } from "../../../src/hooks/useRegions";
import { canEditRequest, editRequestBody, errorKey, type LcCardView } from "../../../src/utils/lifecycleCardModel";

export default function EditLifecycleRequest() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const align = isRTL ? "right" : "left";
  const names = useRegions();

  const [card, setCard] = useState<LcCardView | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false); // not loaded, which is not the same as closed
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressFailed, setAddressFailed] = useState(false);
  const known = useRef<Set<string> | null>(null);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const c = await requestsV2Api.getCard(String(cardId));
      const live = c.data.card;
      setCard(live);
      setNotes(live.notes ?? "");
      setAddressId(live.requestEdit?.addressId ?? null);
      setFailed(false);
    } catch (err: any) {
      const status = err?.response?.status;
      setFailed(status !== 403 && status !== 404);
    } finally {
      setLoading(false);
    }
  }, [cardId]);

  useEffect(() => {
    load();
  }, [load]);

  // Read again on focus: an address added from here is chosen on the way back
  const loadAddresses = useCallback(() => {
    setAddressFailed(false);
    addressApi
      .list()
      .then((res) => {
        const list = res.data.data ?? [];
        const added = known.current && list.find((a) => !known.current!.has(a._id));
        known.current = new Set(list.map((a) => a._id));
        setAddresses(list);
        if (added) setAddressId(added._id);
      })
      .catch(() => setAddressFailed(true));
  }, []);
  useFocusEffect(loadAddresses);

  const body = card ? editRequestBody(card, { notes, addressId }) : null;

  const save = async () => {
    if (!card || !body || saving) return;
    setSaving(true);
    try {
      await requestsV2Api.editRequest(card.requestId!, body);
      alert(t("lc2EditSavedTitle"), t("lc2EditSavedBody"));
      router.back();
    } catch (err: any) {
      const { code } = lifecycleRefusal(err);
      if (code) {
        // Changed elsewhere or the request ended: show the live state again (K.4)
        alert(t("errorTitle"), tr(errorKey(code)));
        setLoading(true);
        await load();
      } else {
        alert(t("errorTitle"), apiError(err).message);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <AuthHeader title={t("lc2EditRequest")} onBack={() => router.back()} />
      {loading ? (
        <SkeletonGroup testID="lc-edit-loading" style={{ padding: 16, gap: 16, alignItems: isRTL ? "flex-end" : "flex-start" }}>
          <Skeleton height={62} radius={14} />
          <Skeleton width="30%" height={14} />
          <Skeleton height={96} radius={18} />
          <Skeleton width="30%" height={14} />
          <Skeleton height={100} radius={14} />
          <Skeleton height={52} radius={26} />
        </SkeletonGroup>
      ) : failed ? (
        <LifecycleMessage testID="lc-edit-failed" symbol="error" title={t("lc2CardFailed")} action={{ label: t("retryLabel"), onPress: () => { setLoading(true); load(); } }} />
      ) : !card || !canEditRequest(card) ? (
        <AppText variant="body" style={{ color: d.muted, textAlign: "center", marginTop: 40, paddingHorizontal: 24 }}>
          {t("lc2EditClosed")}
        </AppText>
      ) : (
        <KeyboardFormView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 16 }} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: d.infoBg, borderColor: d.infoBorder, borderWidth: 1, borderRadius: 14, padding: 12 }}>
            <AppText variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>
              {t("lc2EditHint").replace("{group}", card.bloodGroup)}
            </AppText>
          </View>

          <View style={{ gap: 8 }}>
            <AppText variant="label" weight="semibold" style={{ color: d.text2, textAlign: align }}>{t("lc2Location")}</AppText>
            {/* Where the request is now, when that is not one of the saved addresses */}
            {addresses && !addresses.some((a) => a._id === addressId) ? (
              <AddressPreview city={names.cityLabel(card.location.province ?? "", card.location.city)} province={names.provinceLabel(card.location.province ?? "")} addressLine={card.location.addressLine ?? undefined} />
            ) : null}
            {addresses?.map((a) => (
              <AddressCard key={a._id} address={a} names={names} selected={a._id === addressId} onSelect={() => setAddressId(a._id)} />
            ))}
            {addresses ? (
              <LifecycleButton testID="lc-edit-address-add" label={t("lc2AddAddress")} onPress={() => router.push({ pathname: "/manage-addresses", params: { openForm: "1", back: "1" } })} style={{ minHeight: 46 }} />
            ) : addressFailed ? (
              <>
                <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("newAddressFailed")}</AppText>
                <LifecycleButton testID="lc-edit-address-retry" label={t("retryLabel")} onPress={loadAddresses} />
              </>
            ) : (
              <AddressCardSkeleton actions={false} />
            )}
          </View>

          <View style={{ gap: 8 }}>
            <AppText variant="label" weight="semibold" style={{ color: d.text2, textAlign: align }}>{t("lc2Notes")}</AppText>
            <TextInput
              testID="lc-edit-notes"
              value={notes}
              onChangeText={setNotes}
              maxLength={1000}
              multiline
              placeholder={t("lc2NotesPlaceholder")}
              placeholderTextColor={d.muted}
              style={{ minHeight: 100, borderWidth: 1, borderColor: d.border, borderRadius: 14, padding: 12, color: d.ink, backgroundColor: d.surface, textAlign: align, textAlignVertical: "top" }}
            />
          </View>

          <AppButton
            testID="lc-edit-save"
            label={t("lc2EditSave")}
            loadingLabel={t("lc2EditSaving")}
            isLoading={saving}
            disabled={!body}
            onPress={save}
          />
        </KeyboardFormView>
      )}
    </View>
  );
}
