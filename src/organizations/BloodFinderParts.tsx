// What the blood bank finder and a bank's own page share.
import React, { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { useGuestLayout } from "../components/GuestLayout";
import { useLanguage } from "../context/LanguageContext";
import { timeAgo } from "../utils/timeAgo";
import { workspaceApi } from "../api/organizations";
import type { PublicBloodBank } from "../api/directory";
import { useStockText } from "./BloodStockParts";
import { availabilityOf } from "./finder";
import { can, permissionsAnywhere } from "./workspace";

export function AvailabilityPill({ value }: { value?: string | null }) {
  const d = useDesign();
  const { t } = useStockText();
  const a = availabilityOf(value);
  const c = a.kind === "ok" ? { bg: d.okBg, text: d.okText } : a.kind === "warn" ? { bg: d.warnBg, text: d.warnText } : { bg: d.track, text: d.text2 };
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      <Text style={[styles.pillText, { color: c.text }]}>{t(a.key)}</Text>
    </View>
  );
}

/** "Updated 25 min ago", or that nobody has kept the stock up to date. */
export function useUpdatedText() {
  const { t: appText } = useLanguage();
  const { t } = useStockText();
  return (bank: { stockUpdatedAt?: string | null }) => (bank.stockUpdatedAt ? t("bfUpdated", { when: timeAgo(bank.stockUpdatedAt, appText) }) : t("bfNeverUpdated"));
}

/** Asking a bank for blood, or, for people who work there, its stock. A visitor signs in first. */
export function useBankActions() {
  const router = useRouter();
  const guest = useGuestLayout();
  const [mine, setMine] = useState<string[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (guest) return;
      workspaceApi
        .organizations()
        .then((list) => setMine(list.filter((o) => o.type === "bloodbank" && can({ permissions: permissionsAnywhere(o) }, "inventory.view")).map((o) => o.id)))
        .catch(() => {});
    }, [guest]),
  );
  const signedIn = (then: () => void) => (guest ? guest.requireLogin() : then());
  return {
    signedIn,
    worksAt: (b: PublicBloodBank) => mine.includes(String(b.organizationId)),
    ask: (b: PublicBloodBank, group: string, component: string) =>
      signedIn(() => router.push({ pathname: "/blood-request/new", params: { branchId: b.branchId, bankName: b.name, ...(group ? { group, component } : {}) } })),
    openStock: (b: PublicBloodBank) => router.push({ pathname: "/organization/stock/[orgId]", params: { orgId: b.organizationId, branchId: b.branchId } }),
    openBank: (b: PublicBloodBank, group: string, component: string) =>
      router.push({ pathname: (guest ? "/guest/blood-bank/[id]" : "/blood-bank/[id]") as "/blood-bank/[id]", params: { id: b._id, ...(group ? { group, component } : {}) } }),
  };
}

const styles = StyleSheet.create({
  pill: { borderRadius: 9, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { ...textStyle("bodySmall", "semibold") },
});
