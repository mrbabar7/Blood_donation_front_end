// RL-77 "Edit notes and location": after sending, the seeker can change only the
// request's notes and its location (one of their saved addresses). The blood group
// and everything else stay as sent (Q-DISC-4). The change applies to the whole
// request and reaches its open cards; it is sent with the request version the
// seeker saw, so an edit made on another device is never overwritten.
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../../src/components/AuthKit";
import AppText from "../../../src/components/AppText";
import AppButton from "../../../src/components/AppButton";
import ScreenLoader from "../../../src/components/ScreenLoader";
import { useDesign } from "../../../src/theme/redesign";
import { useLanguage } from "../../../src/context/LanguageContext";
import { useAlert } from "../../../src/context/AlertContext";
import type { TranslationKey } from "../../../src/i18n/translations";
import { addressApi, type Address } from "../../../src/api/address";
import { apiError } from "../../../src/api/client";
import { lifecycleRefusal, requestsV2Api } from "../../../src/api/requests";
import { canEditRequest, editRequestBody, errorKey, type LcCardView } from "../../../src/utils/lifecycleCardModel";

export default function EditLifecycleRequest() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";

  const [card, setCard] = useState<LcCardView | null>(null);
  const [loading, setLoading] = useState(true);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, a] = await Promise.all([requestsV2Api.getCard(String(cardId)), addressApi.list().catch(() => null)]);
      const live = c.data.card;
      setCard(live);
      setNotes(live.notes ?? "");
      setAddressId(live.requestEdit?.addressId ?? null);
      setAddresses(a?.data?.data ?? []);
    } catch (err: any) {
      alert(t("errorTitle"), apiError(err).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);

  useEffect(() => {
    load();
  }, [load]);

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
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={t("lc2EditRequest")} onBack={() => router.back()} />
      {loading ? (
        <ScreenLoader />
      ) : !card || !canEditRequest(card) ? (
        <AppText variant="body" style={{ color: d.muted, textAlign: "center", marginTop: 40, paddingHorizontal: 24 }}>
          {t("lc2EditClosed")}
        </AppText>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 16 }} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: d.infoBg, borderColor: d.infoBorder, borderWidth: 1, borderRadius: 14, padding: 12 }}>
            <AppText variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>
              {t("lc2EditHint").replace("{group}", card.bloodGroup)}
            </AppText>
          </View>

          <View style={{ gap: 8 }}>
            <AppText variant="label" weight="semibold" style={{ color: d.text2, textAlign: align }}>{t("lc2Location")}</AppText>
            {addresses.map((a) => {
              const on = a._id === addressId;
              return (
                <Pressable
                  key={a._id}
                  testID={`lc-edit-address-${a._id}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setAddressId(a._id)}
                  style={{ borderWidth: on ? 2 : 1, borderColor: on ? d.teal : d.border, backgroundColor: d.surface, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44, flexDirection: row, gap: 10, alignItems: "center" }}
                >
                  <View style={{ flex: 1 }}>
                    <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{`${a.city}, ${a.province}`}</AppText>
                    {a.addressLine ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{a.addressLine}</AppText> : null}
                  </View>
                </Pressable>
              );
            })}
            {!addresses.length ? (
              <AppButton label={t("lc2ErrAddressRequired")} variant="outline" height={46} onPress={() => router.push("/manage-addresses")} />
            ) : null}
            {!addressId ? (
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>
                {`${card.location.city}${card.location.province ? `, ${card.location.province}` : ""}`}
              </AppText>
            ) : null}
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
        </ScrollView>
      )}
    </View>
  );
}
