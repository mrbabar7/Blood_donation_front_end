import React, { useCallback, useState } from "react";
import { ScrollView, View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import { useFocusEffect, useRouter } from "expo-router";
import { privacyOf, visibilityUpdate, type DonorPrivacy, type Visibility } from "../src/account/donorVisibility";
import { apiError } from "../src/api/client";
import { donorApi } from "../src/api/donor";
import { userApi } from "../src/api/user";
import { DetailHeader } from "../src/components/DesignKit";
import ScreenLoader from "../src/components/ScreenLoader";
import { SettingsCard, SettingsChoice, SettingsFailed, SettingsHeading, SettingsNote, SettingsRow, SettingsSection, SettingsSwitch, settingsPage } from "../src/components/SettingsKit";
import { useAlert } from "../src/context/AlertContext";
import { useLanguage } from "../src/context/LanguageContext";
import type { TranslationKey } from "../src/i18n/translations";
import { useDesign } from "../src/theme/redesign";

const CHOICES: [Visibility, TranslationKey, TranslationKey][] = [
  ["nearby", "privNearby", "privNearbyDesc"],
  ["city", "privCity", "privCityDesc"],
  ["hidden", "privHidden", "privHiddenDesc"],
];

type Donor = { status: "loading" | "failed" | "none" } | { status: "ready"; privacy: DonorPrivacy };

export default function PrivacyData() {
  const d = useDesign();
  const { t } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const [donor, setDonor] = useState<Donor>({ status: "loading" });
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState<number | null>(null);

  // Read again on return, so the number of blocked users is right after unblocking someone
  const load = useCallback(() => {
    donorApi
      .checkStatus({ fresh: true })
      .then(({ data }) => setDonor(data.registered ? { status: "ready", privacy: privacyOf(data.donor) } : { status: "none" }))
      .catch(() => setDonor((old) => (old.status === "loading" ? { status: "failed" } : old)));
    userApi.listBlocked().then((res) => setBlocked(res.data.count ?? 0)).catch(() => {});
  }, []);
  useFocusEffect(load);
  const retry = () => {
    setDonor({ status: "loading" });
    load();
  };

  // One change at a time: a slower earlier answer can't undo a later choice
  const save = async (next: DonorPrivacy, payload: Record<string, unknown>) => {
    if (saving || donor.status !== "ready") return;
    const before = donor;
    setSaving(true);
    setDonor({ status: "ready", privacy: next });
    try {
      await donorApi.updateProfile(payload);
    } catch (err) {
      setDonor(before);
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const askForData = () =>
    alert(t("requestYourDataTitle"), t("requestYourDataBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("goToContactUs"), onPress: () => router.push("/contact") },
    ]);

  const whoCanSeeMe = () => {
    if (donor.status === "none") return <SettingsNote symbol="info">{t("privNotDonor")}</SettingsNote>;
    if (donor.status !== "ready")
      return (
        <SettingsCard>
          <SettingsFailed testID="privacy-failed" title={t("privLoadFailed")} body={t("setLoadFailedBody")} onRetry={retry} />
        </SettingsCard>
      );
    const { privacy } = donor;
    return (
      <>
        <SettingsCard>
          <View accessibilityRole="radiogroup" accessibilityLabel={t("privSecWho")}>
            {CHOICES.map(([key, label, hint], i) => (
              <SettingsChoice
                key={key}
                testID={`visibility-${key}`}
                label={t(label)}
                hint={t(hint)}
                selected={privacy.visibility === key}
                onPress={() => privacy.visibility !== key && save({ ...privacy, visibility: key }, visibilityUpdate(key))}
                last={i === CHOICES.length - 1}
              />
            ))}
          </View>
        </SettingsCard>
        <View style={{ marginTop: 12 }}>
          <SettingsCard>
            <SettingsSwitch testID="exact-distance" label={t("privExactDistance")} hint={t("privExactDistanceDesc")} value={privacy.exactDistance} onChange={(v) => save({ ...privacy, exactDistance: v }, { showExactDistance: v })} last />
          </SettingsCard>
        </View>
      </>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("privacyAndData")} onBack={() => router.back()} />
      {donor.status === "loading" ? (
        <ScreenLoader />
      ) : (
        <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
          <View style={{ marginTop: 8 }}>
            <SettingsHeading>{t("privSecWho")}</SettingsHeading>
            {whoCanSeeMe()}
          </View>

          <SettingsSection title={t("privSecData")}>
            <SettingsRow symbol="download" label={t("privDownload")} hint={t("privDownloadDesc")} onPress={askForData} />
            <SettingsRow testID="privacy-blocked" symbol="block" label={t("blockedUsersTitle")} value={blocked ? String(blocked) : undefined} onPress={() => router.push("/blocked-users")} />
            <SettingsRow symbol="history" label={t("privLocationHistory")} value={t("privNotStored")} />
            <SettingsRow icon="document-text-outline" label={t("readPrivacyPolicy")} onPress={() => router.push("/legal/privacy")} last />
          </SettingsSection>

          <SettingsNote symbol="shield" style={{ marginTop: 16, marginBottom: 24 }}>{t("privNote")}</SettingsNote>

          <SettingsCard>
            <SettingsRow testID="privacy-delete" icon="trash-outline" danger label={t("deleteMyAccount")} hint={t("privDeleteHint")} onPress={() => router.push("/account-settings")} last />
          </SettingsCard>
          <BottomInset />
        </ScrollView>
      )}
    </View>
  );
}
