import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import AppText from "../../src/components/AppText";
import CoachMarks from "../../src/components/CoachMarks";
import { DetailHeader } from "../../src/components/DesignKit";
import FadeUp from "../../src/components/FadeUp";
import Icon from "../../src/components/Icon";
import KeyboardFormView from "../../src/components/KeyboardFormView";
import ModeSwitch from "../../src/components/ModeSwitch";
import { SettingsRow, SettingsSection } from "../../src/components/SettingsKit";
import UserAvatar from "../../src/components/UserAvatar";
import { addressApi } from "../../src/api/address";
import { donorApi } from "../../src/api/donor";
import { useAuth } from "../../src/context/AuthContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { useLogout } from "../../src/context/LogoutContext";
import { useRole } from "../../src/context/RoleContext";
import { useCoachScroll } from "../../src/hooks/useCoachScroll";
import { useFocusRefresh } from "../../src/hooks/useFocusRefresh";
import DonorRegistrationForm from "../../src/profile/DonorRegistrationForm";
import { AddressesRow, DonorFailed, DonorIdentity, DonorInvitation, DonorLoading, RequestDetails } from "../../src/profile/ProfileSections";
import { donorAfter, profileSections, showsDonorBadge, type DonorState, type ProfileSection, type SavedAddresses } from "../../src/profile/profileModel";
import { useDonorRegistration } from "../../src/profile/useDonorRegistration";
import { useDesign } from "../../src/theme/redesign";

export default function Profile() {
  const d = useDesign();
  const router = useRouter();
  const { user } = useAuth();
  const { mode } = useRole();
  const { language, t, isRTL } = useLanguage();
  const askToLogOut = useLogout();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";

  const modeCoachRef = useRef<View>(null);
  const addressCoachRef = useRef<View>(null);
  const accountCoachRef = useRef<View>(null);
  const helpCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();

  const [donor, setDonor] = useState<DonorState>({ status: "loading" });
  const [addresses, setAddresses] = useState<SavedAddresses>(undefined);
  const [registering, setRegistering] = useState(false);
  // "Register as a donor" on another page opens the form itself, not only this page
  const { register } = useLocalSearchParams<{ register?: string }>();
  useEffect(() => {
    if (!register) return;
    setRegistering(true);
    router.setParams({ register: undefined });
  }, [register, router]);
  // The guide waits for another visit: it must not open over the form or over "your profile is live"
  const formOpened = useRef(false);
  if (registering) formOpened.current = true;
  const [refreshing, setRefreshing] = useState(false);

  // Runs again when this tab is opened and something may have changed: the donor profile or
  // an address was edited on another page, or the last good answer is older than 10 seconds.
  const load = useCallback(async ({ fresh }: { fresh: boolean }): Promise<boolean> => {
    const [status, saved] = await Promise.allSettled([donorApi.checkStatus({ fresh }), addressApi.list()]);
    setDonor((known) => donorAfter(known, status.status === "fulfilled" ? status.value.data : null));
    setAddresses((known) => (saved.status === "fulfilled" ? saved.value.data.data ?? [] : known ?? null));
    return status.status === "fulfilled" && saved.status === "fulfilled";
  }, []);
  const { refresh } = useFocusRefresh(load);

  const retry = () => {
    setDonor({ status: "loading" });
    void refresh(true);
  };

  const registration = useDonorRegistration({
    name: user?.name ?? "",
    onSaved: () => {
      setRegistering(false);
      setDonor({ status: "registered", donor: { bloodType: registration.answers.bloodType, district: registration.place.value.city, province: registration.place.value.province } });
      void refresh(true);
    },
    // It may have been saved all the same, or on another phone
    onFailed: () => void refresh(true),
  });

  const sections = profileSections(mode, donor.status);
  const addressesRow = (
    <View ref={addressCoachRef} collapsable={false}>
      <AddressesRow addresses={addresses} onPress={() => router.push("/manage-addresses")} />
    </View>
  );
  const show: Record<ProfileSection, () => React.ReactNode> = {
    identity: () => (
      <DonorIdentity donor={donor.status === "registered" ? donor.donor : {}} onCard={() => router.push("/donor-card")} onEdit={() => router.push("/edit-profile")}>
        {addressesRow}
      </DonorIdentity>
    ),
    invitation: () => (registering ? <DonorRegistrationForm form={registration} onCancel={() => setRegistering(false)} /> : <DonorInvitation onRegister={() => setRegistering(true)} />),
    donorLoading: () => <DonorLoading />,
    donorFailed: () => <DonorFailed onRetry={retry}>{addressesRow}</DonorFailed>,
    request: () => <RequestDetails addresses={addresses}>{addressesRow}</RequestDetails>,
    details: () => <SettingsSection title={t("profMyDetails")}>{addressesRow}</SettingsSection>,
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("tabProfile")} menu />
      <KeyboardFormView
        footer={null}
        scrollRef={coachScroll.props.ref}
        onScroll={coachScroll.props.onScroll}
        scrollEventThrottle={coachScroll.props.scrollEventThrottle}
        style={{ backgroundColor: d.canvas }}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await refresh(true);
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={[styles.person, { flexDirection: row }]}>
          <UserAvatar user={user} size={64} backgroundColor={d.buttonBottom} textColor="#FFFFFF" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="h2" numberOfLines={2} style={{ color: d.ink, textAlign: align }}>{user?.name || t("yourProfile")}</AppText>
            {!!user?.email && <AppText variant="label" weight="regular" numberOfLines={1} style={{ color: d.muted, textAlign: align }}>{user.email}</AppText>}
            {showsDonorBadge(mode, donor.status) && (
              <View testID="profile-badge" style={[styles.badge, { flexDirection: row, alignSelf: isRTL ? "flex-end" : "flex-start", backgroundColor: d.tealTint }]}>
                <Icon symbol="check" size={15} color={d.teal} />
                <AppText variant="bodySmall" weight="semibold" style={{ color: d.teal }}>{t("profRegisteredDonor")}</AppText>
              </View>
            )}
          </View>
        </View>

        <View ref={modeCoachRef} collapsable={false}>
          <ModeSwitch />
        </View>

        <FadeUp key={mode} duration={240}>
          {sections.map((s) => (
            <React.Fragment key={s}>{show[s]()}</React.Fragment>
          ))}
        </FadeUp>

        <View ref={accountCoachRef} collapsable={false}>
          <SettingsSection title={t("accountSectionLabel")}>
            <SettingsRow symbol="settings" label={t("accountSettingsMenu")} hint={t("profAccountHint")} onPress={() => router.push("/account-settings")} />
            <SettingsRow symbol="notifications" label={t("notificationPrefsMenu")} onPress={() => router.push("/notification-preferences")} />
            <SettingsRow symbol="phone" label={t("profCallAlerts")} onPress={() => router.push("/call-alerts-setup")} />
            <SettingsRow symbol="shield" label={t("privacyDataMenu")} onPress={() => router.push("/privacy-data")} />
            <SettingsRow symbol="language" label={t("languageMenuPrefix")} value={language === "ur" ? "اردو" : "English"} onPress={() => router.push("/language")} last />
          </SettingsSection>
        </View>

        <View ref={helpCoachRef} collapsable={false}>
          <SettingsSection title={t("supportLegalSectionLabel")}>
            <SettingsRow icon="headset-outline" label={t("helpCenterMenu")} onPress={() => router.push("/help-center")} />
            <SettingsRow symbol="info" label={t("aboutRow")} onPress={() => router.push("/about")} last />
          </SettingsSection>
        </View>

        <SettingsSection title={t("communitySectionLabel")}>
          <SettingsRow symbol="groups" label={t("ourHeroes")} onPress={() => router.push("/heroes")} />
          <SettingsRow icon="star-outline" label={t("reviewsRatings")} onPress={() => router.push("/reviews")} last />
        </SettingsSection>

        <Pressable
          testID="profile-logout"
          onPress={askToLogOut}
          accessibilityRole="button"
          style={({ pressed }) => [styles.logout, { flexDirection: row, backgroundColor: d.redTint, borderColor: d.dark ? d.red + "66" : "#F1CFCB", opacity: pressed ? 0.8 : 1 }]}
        >
          <Icon symbol="logout" size={20} color={d.red} />
          <AppText variant="button" style={{ color: d.red }}>{t("logOut")}</AppText>
        </Pressable>
      </KeyboardFormView>
      <CoachMarks
        active={(donor.status === "registered" || donor.status === "unregistered") && !formOpened.current}
        screen="profile"
        scroller={coachScroll.scroller}
        steps={[
          { id: "mode", title: t("coachProfileModeTitle"), description: t("coachProfileModeBody"), target: modeCoachRef },
          { id: "address", title: t("coachProfileAddressTitle"), description: t("coachProfileAddressBody"), target: addressCoachRef },
          { id: "account", title: t("coachProfileAccountTitle"), description: t("coachProfileAccountBody"), target: accountCoachRef },
          { id: "help", title: t("coachProfileHelpTitle"), description: t("coachProfileHelpBody"), target: helpCoachRef },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 32 },
  person: { alignItems: "center", gap: 14, paddingHorizontal: 4, paddingTop: 6, paddingBottom: 18 },
  badge: { alignItems: "center", gap: 5, marginTop: 6, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  logout: { marginTop: 24, minHeight: 52, borderRadius: 30, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 9 },
});
