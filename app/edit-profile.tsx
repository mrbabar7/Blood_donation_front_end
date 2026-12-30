import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "../src/components/AppText";
import BloodGroupPicker from "../src/components/BloodGroupPicker";
import { Card, DetailHeader, FormField, LargeButton, SmallButton } from "../src/components/DesignKit";
import DonorTypePicker from "../src/components/DonorTypePicker";
import KeyboardFormView from "../src/components/KeyboardFormView";
import LocationFields from "../src/components/location/LocationFields";
import RequireAuth from "../src/components/RequireAuth";
import RequireMode from "../src/components/RequireMode";
import Skeleton, { SkeletonGroup } from "../src/components/Skeleton";
import { SettingsCard, SettingsFailed, SettingsHeading, settingsPage } from "../src/components/SettingsKit";
import { FooterBar } from "../src/components/StickyFooter";
import { apiError } from "../src/api/client";
import { donorApi } from "../src/api/donor";
import { useAlert } from "../src/context/AlertContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useToast } from "../src/context/ToastContext";
import { useLeaveGuard } from "../src/hooks/useLeaveGuard";
import { useLocationForm } from "../src/hooks/useLocationForm";
import { useDonorTypeText } from "../src/i18n/donorTypeStrings";
import { placeErrors } from "../src/location/form";
import { donorChanges, editOf, editProblems, placeOfDonor, type DonorEdit, type MyDonor } from "../src/profile/donorDetails";
import { DonorInvitation } from "../src/profile/ProfileSections";
import { phoneFrom, phonePrefix, phoneTyped } from "../src/profile/registrationRules";
import { useMyDonor } from "../src/profile/useMyDonor";
import { useDesign } from "../src/theme/redesign";

function EditProfileScreen() {
  const d = useDesign();
  const { t } = useLanguage();
  const router = useRouter();
  const mine = useMyDonor();
  const leave = useCallback(() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/profile")), [router]);
  if (mine.status === "registered") return <EditForm donor={mine.donor} leave={leave} />;
  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("editDonorProfile")} onBack={leave} />
      {mine.status === "loading" ? (
        <FormLoading />
      ) : (
        <ScrollView contentContainerStyle={settingsPage}>
          {mine.status === "failed" ? (
            <SettingsCard>
              <SettingsFailed testID="edit-donor-failed" title={t("profLoadFailedTitle")} body={t("profLoadFailedBody")} onRetry={mine.reload} />
            </SettingsCard>
          ) : (
            <DonorInvitation onRegister={() => router.replace("/(tabs)/profile?register=1")} />
          )}
        </ScrollView>
      )}
    </View>
  );
}

/** The form while the saved answers are on the way: the name and number, then the blood groups. */
function FormLoading() {
  const { t, isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  return (
    <View testID="edit-donor-loading" style={settingsPage}>
      <SettingsHeading>{t("edContact")}</SettingsHeading>
      <SkeletonGroup>
        <Card style={[styles.card, { alignItems: isRTL ? "flex-end" : "flex-start" }]}>
          {[0, 1].map((i) => (
            <React.Fragment key={i}>
              <Skeleton width="34%" height={13} />
              <Skeleton height={50} radius={14} />
            </React.Fragment>
          ))}
        </Card>
      </SkeletonGroup>
      <View style={styles.section}>
        <SettingsHeading>{t("bloodGroupLabel2")}</SettingsHeading>
        <SkeletonGroup style={{ gap: 10 }}>
          {[0, 1].map((i) => (
            <View key={i} style={{ flexDirection: row, gap: 10 }}>
              {[0, 1, 2, 3].map((j) => <Skeleton key={j} height={48} radius={14} style={{ flex: 1 }} />)}
            </View>
          ))}
        </SkeletonGroup>
      </View>
    </View>
  );
}

function EditForm({ donor, leave }: { donor: MyDonor; leave: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const toast = useToast();
  const router = useRouter();
  const donorText = useDonorTypeText();
  const [edit, setEdit] = useState<DonorEdit>(() => editOf(donor));
  const place = useLocationForm({ withLine: false, initial: () => placeOfDonor(donor) });
  const [checked, setChecked] = useState(false); // problems are marked after the first try to save
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const busy = saving || deleting;

  const set = (patch: Partial<DonorEdit>) => setEdit((e) => ({ ...e, ...patch }));
  const changes = donorChanges(donor, edit, place.value);
  const problems = editProblems(donor, edit);
  const placeProblems = placeErrors(place.value, place.regions, { saved: { province: donor.province ?? "", city: donor.district ?? "" } });
  const invalid = Object.keys(problems).length + Object.keys(placeProblems).length > 0;
  const { back, gesture } = useLeaveGuard({ dirty: !!changes, busy, leave });

  const save = async () => {
    setChecked(true);
    if (invalid) return;
    if (!changes) return leave();
    setSaving(true);
    try {
      await donorApi.updateProfile(changes);
      toast(t("edSaved"));
      leave();
    } catch (err) {
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await donorApi.deleteProfile();
      toast(t("donorProfileDeletedBody"));
      router.replace("/(tabs)/profile");
    } catch (err) {
      alert(t("couldntDeleteProfile"), apiError(err).message);
    } finally {
      setDeleting(false);
    }
  };
  const askToRemove = () =>
    alert(t("deleteDonorProfileButton"), t("deleteDonorProfileBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("delete"), style: "destructive", onPress: remove },
    ]);

  const align = isRTL ? "right" : "left";
  const error = (key?: Parameters<typeof t>[0]) => (checked && key ? t(key) : undefined);
  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      {gesture}
      <DetailHeader title={t("editDonorProfile")} onBack={back} />
      <KeyboardFormView
        style={{ backgroundColor: d.canvasAlt }}
        contentContainerStyle={settingsPage}
        showsVerticalScrollIndicator={false}
        footer={
          <FooterBar>
            {checked && invalid ? <AppText testID="edit-fix" accessibilityLiveRegion="polite" variant="label" weight="semibold" style={{ color: d.red, textAlign: align, marginBottom: 8 }}>{t("addrFixFields")}</AppText> : null}
            <LargeButton label={t("saveChanges")} loading={saving} disabled={deleting || place.busy} onPress={save} />
          </FooterBar>
        }
      >
        <View pointerEvents={busy ? "none" : "auto"}>
          <SettingsHeading>{t("edContact")}</SettingsHeading>
          <Card style={styles.card}>
            <FormField label={t("fullNameLabel")} value={edit.fullName} error={error(problems.fullName)} autoComplete="name" onChangeText={(fullName) => set({ fullName })} />
            <FormField label={t("mobileNumberLabel")} prefix={phonePrefix(edit.mobileNumber)} value={phoneTyped(edit.mobileNumber)} error={error(problems.mobileNumber)} onChangeText={(v) => set({ mobileNumber: phoneFrom(v) })} keyboardType="phone-pad" placeholder="300 1234567" />
          </Card>

          <View style={styles.section}>
            <SettingsHeading>{t("bloodGroupLabel2")}</SettingsHeading>
            <BloodGroupPicker value={edit.bloodType || null} onChange={(bloodType) => set({ bloodType })} />
          </View>

          <View style={styles.section}>
            <SettingsHeading>{donorText("donorTypeQuestion")}</SettingsHeading>
            <DonorTypePicker value={edit} onChange={set} />
          </View>

          <View style={styles.section}>
            <SettingsHeading>{t("lc2Location")}</SettingsHeading>
            <LocationFields form={place} errors={checked ? placeProblems : undefined} title={null} />
          </View>

          <View style={styles.section}>
            <SettingsHeading>{t("deleteDonorProfileButton")}</SettingsHeading>
            <Card style={styles.card}>
              <AppText variant="body" style={{ color: d.text2, textAlign: align }}>{t("edDeleteHint")}</AppText>
              <SmallButton label={t("deleteDonorProfileButton")} variant="dangerOutline" height={50} loading={deleting} disabled={saving} onPress={askToRemove} />
            </Card>
          </View>
        </View>
      </KeyboardFormView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: 20, gap: 14 },
  section: { marginTop: 24 },
});

export default function EditProfile() {
  return (
    <RequireAuth>
      <RequireMode mode="donor">
        <EditProfileScreen />
      </RequireMode>
    </RequireAuth>
  );
}
