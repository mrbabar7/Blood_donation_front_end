import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppButton from "../src/components/AppButton";
import AppText from "../src/components/AppText";
import Icon from "../src/components/Icon";
import RescueEmergency from "../src/components/RescueEmergency";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useLogout } from "../src/context/LogoutContext";
import { useRole } from "../src/context/RoleContext";
import { resetTo } from "../src/navigation/stackReset";
import { signedInStart } from "../src/navigation/workspaceStore";
import { useDesign } from "../src/theme/redesign";

/**
 * Shown instead of the account while the server can't confirm the saved session. It holds
 * nothing of the account, only what works without a connection.
 */
export default function OfflinePage() {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useLanguage();
  const { booting, token, unconfirmed, confirmSession } = useAuth();
  const { mode, loadingRole } = useRole();
  const askLogout = useLogout();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const left = useRef(false);
  const waited = useRef(false);
  if (unconfirmed) waited.current = true;

  useEffect(() => {
    if (booting || loadingRole || unconfirmed || left.current) return;
    // A session that ended is taken to the login page by the sign-out itself
    if (!token && waited.current) return;
    left.current = true;
    resetTo(router, token ? signedInStart(mode) : "/guest-home");
  }, [booting, loadingRole, unconfirmed, token, mode, router]);

  const retry = async () => {
    setBusy(true);
    setFailed(false);
    const answered = await confirmSession();
    setBusy(false);
    setFailed(!answered);
  };

  return (
    <ScrollView
      style={{ backgroundColor: d.canvas }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
    >
      <View style={styles.middle}>
        <View style={[styles.tile, { backgroundColor: d.warnBg }]}>
          <Icon name="cloud-offline-outline" size={32} color={d.warnIcon} />
        </View>
        <AppText variant="h2" accessibilityRole="header" style={{ color: d.ink, textAlign: "center" }}>{t("offlineTitle")}</AppText>
        <AppText variant="body" style={{ color: d.text2, textAlign: "center" }}>
          {t(unconfirmed === "expired" ? "offlineExpiredBody" : "offlineBody")}
        </AppText>
        {failed ? (
          <AppText testID="offline-still" variant="bodySmall" accessibilityLiveRegion="polite" style={{ color: d.warnText, textAlign: "center" }}>
            {t("offlineStill")}
          </AppText>
        ) : null}
      </View>
      <RescueEmergency line={t("offlineRescueHint")} />
      <View style={styles.actions}>
        <AppButton testID="offline-retry" label={t("profTryAgain")} loadingLabel={t("offlineChecking")} isLoading={busy} onPress={retry} />
        <AppButton testID="offline-logout" label={t("logOut")} variant="outline" plain disabled={busy} onPress={askLogout} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 20, gap: 24 },
  middle: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  tile: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  actions: { gap: 12 },
});
