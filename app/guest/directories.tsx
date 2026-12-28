// Other Services for a visitor without an account: the same three services. Registering an
// organization needs an account.
import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { BottomInset } from "../../src/components/StickyFooter";
import { useRouter } from "expo-router";
import GuestLayout, { useGuestLayout } from "../../src/components/GuestLayout";
import { useOrgText } from "../../src/i18n/organizationTranslations";
import PlaceRow from "../../src/organizations/PlaceRow";
import ServiceCards from "../../src/organizations/ServiceCards";
import { AppGreen, BankHeader, BankLink, useBankLook } from "../../src/organizations/BankKit";

function GuestServices() {
  const { c } = useBankLook();
  const { t } = useOrgText();
  const router = useRouter();
  const guest = useGuestLayout();
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("servicesModeTitle")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/guest-home"))} />
      <ScrollView contentContainerStyle={styles.content}>
        <PlaceRow />
        <ServiceCards onOpen={(type) => router.push({ pathname: "/guest/directory/[type]", params: { type } })} />
        <BankLink icon="plus" label={t("registerOrganization")} onPress={() => guest?.requireLogin()} />
        <BottomInset />
      </ScrollView>
    </View>
  );
}

export default function GuestDirectories() {
  return (
    <GuestLayout>
      <AppGreen.Provider value>
        <GuestServices />
      </AppGreen.Provider>
    </GuestLayout>
  );
}

const styles = StyleSheet.create({ content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 32 } });
