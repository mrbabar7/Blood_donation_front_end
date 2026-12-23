import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Card, DetailHeader, LargeButton, SmallButton } from "../components/DesignKit";
import ScreenLoader from "../components/ScreenLoader";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { useOrgText } from "../i18n/organizationTranslations";
import { workspaceApi } from "../api/organizations";
import { can } from "./workspace";

// The old owner-only blood bank screens (stock levels and reservations) were retired in
// F10. Their routes stay so old links and notifications still land somewhere useful: a
// member of a verified blood bank goes straight to the workspace screen that replaced
// them; anyone else is told where blood banks are managed now.
export default function MovedToWorkspace({ target }: { target: "inventory" | "reservations" }) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const align = isRTL ? "right" : "left";

  useEffect(() => {
    let alive = true;
    workspaceApi
      .organizations()
      .then((orgs) => {
        if (!alive) return;
        const perm = target === "inventory" ? "inventory.view" : "reservations.view";
        const org = orgs.find((o) => o.type === "bloodbank" && can(o, perm));
        if (org) router.replace({ pathname: `/organization/${target}/[orgId]` as any, params: { orgId: org.id } });
        else setChecked(true);
      })
      .catch(() => alive && setChecked(true));
    return () => {
      alive = false;
    };
  }, [target, router]);

  if (!checked) return <ScreenLoader />;
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t(target === "inventory" ? "inventoryTitle" : "reservationsTitle")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/home"))} />
      <Card style={styles.card}>
        <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("movedTitle")}</Text>
        <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t(target === "inventory" ? "movedInventoryBody" : "movedReservationsBody")}</Text>
        <LargeButton label={t("registerBloodBank")} onPress={() => router.replace("/register-organization")} style={{ marginTop: 16 }} />
        <SmallButton label={t("openOtherServices")} onPress={() => router.replace("/organization")} style={{ marginTop: 10, alignSelf: isRTL ? "flex-end" : "flex-start" }} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { margin: 20, padding: 18 },
  title: { ...textStyle("h4") },
  body: { ...textStyle("body"), marginTop: 8 },
});
