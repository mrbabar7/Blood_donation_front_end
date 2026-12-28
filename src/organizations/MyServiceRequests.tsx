// My requests in Other Services: what the person asked blood banks for, and the way to their
// ambulance and hospital requests.
import React, { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { BottomInset } from "../components/StickyFooter";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BloodBankRequests from "../components/BloodBankRequests";
import { useOrgText } from "../i18n/organizationTranslations";
import { BankText, LineIcon, useBankLook, PAGE_END } from "./BankKit";

const TABS = [["active", "requestsActive"], ["history", "requestsHistory"]] as const;
const OTHER = [["ambulance", "myAmbulanceRequests", "/ambulance-trips"], ["hospital", "myHospitalRequests", "/hospital-requests"]] as const;

export default function MyServiceRequests() {
  const { c, row } = useBankLook();
  const { t } = useOrgText();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"active" | "history">("active");
  const [refreshes, setRefreshes] = useState(0);
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 4 }}>
        <BankText size="page">{t("tabMyRequests")}</BankText>
      </View>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={false} onRefresh={() => setRefreshes((n) => n + 1)} />}>
        <View accessibilityRole="tablist" style={[styles.track, { flexDirection: row, backgroundColor: c.surface, borderColor: c.line }]}>
          {TABS.map(([key, label]) => {
            const on = key === tab;
            return (
              <Pressable key={key} onPress={() => setTab(key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t(label)} style={[styles.tab, on && { backgroundColor: c.maroon }]}>
                <BankText size="link" color={on ? "#FFFFFF" : c.text}>{t(label)}</BankText>
              </Pressable>
            );
          })}
        </View>
        <BloodBankRequests key={tab} tab={tab} refreshKey={refreshes} whole />
        <View style={{ gap: 10 }}>
          {OTHER.map(([icon, label, to]) => (
            <Pressable key={to} onPress={() => router.push(to)} accessibilityRole="button" accessibilityLabel={t(label)} style={({ pressed }) => [styles.link, { flexDirection: row, backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.7 : 1 }]}>
              <LineIcon name={icon} size={22} color={icon === "ambulance" ? c.amberInk : c.greenInk} />
              <BankText size="strong" style={{ flex: 1 }}>{t(label)}</BankText>
              <LineIcon name="next" size={18} color={c.muted} />
            </Pressable>
          ))}
        </View>
        <BottomInset />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
  track: { gap: 4, borderWidth: 1, borderRadius: 15, padding: 4 },
  tab: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  link: { alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, minHeight: 60 },
});
