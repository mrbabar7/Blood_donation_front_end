// The bar under the main pages of a blood bank: Today, requests, stock, messages and the
// rest. Each member sees the pages their roles allow. Other organizations have no bar.
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "../components/Icon";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { workspaceApi } from "../api/organizations";
import { useStockText } from "./BloodStockParts";
import { bankPages, permissionsAnywhere, type BankPage } from "./workspace";

const PAGES: Record<BankPage, { icon: MaterialSymbolName; label: string }> = {
  today: { icon: "home", label: "barToday" },
  requests: { icon: "taskAlt", label: "barRequests" },
  stock: { icon: "bloodtype", label: "barStock" },
  messages: { icon: "forum", label: "barMessages" },
  more: { icon: "menu", label: "barMore" },
};
// The pages of each bank, kept so the bar doesn't blink between them.
const known = new Map<string, BankPage[]>();

export default function BankBar({ orgId, active, branchId }: { orgId: string; active: BankPage; branchId?: string | null }) {
  const d = useDesign();
  const { t, row } = useStockText();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [pages, setPages] = useState(known.get(orgId) ?? null);

  useFocusEffect(
    useCallback(() => {
      workspaceApi
        .organizations()
        .then((list) => {
          const org = list.find((o) => o.id === orgId);
          const next = org?.type === "bloodbank" ? bankPages(permissionsAnywhere(org)) : [];
          known.set(orgId, next);
          setPages(next);
        })
        .catch(() => {});
    }, [orgId]),
  );
  if (!pages?.length) return null;

  const open = (page: BankPage) => {
    if (page === active) return;
    const params = { orgId, ...(branchId ? { branchId } : {}) };
    // Today and More are one page at the bottom; the others open over it, one at a time.
    if (page === "today" || page === "more") return router.dismissTo({ pathname: "/organization/org/[orgId]", params: { ...params, view: page } });
    const pathname = ({ requests: "/organization/blood-requests/[orgId]", stock: "/organization/stock/[orgId]", messages: "/organization/messages/[orgId]" } as const)[page];
    if (active === "today" || active === "more") router.push({ pathname, params });
    else router.replace({ pathname, params });
  };
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { flexDirection: row, backgroundColor: d.surface, borderTopColor: d.border, paddingBottom: Math.max(insets.bottom, 6) }]}>
      {pages.map((page) => {
        const on = page === active;
        return (
          <Pressable key={page} onPress={() => open(page)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t(PAGES[page].label)} style={styles.item}>
            <Icon symbol={PAGES[page].icon} size={22} color={on ? d.garnetInk : d.text2} />
            <Text numberOfLines={1} style={[styles.label, { color: on ? d.garnetInk : d.text2 }]}>{t(PAGES[page].label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: 1, paddingTop: 6 },
  item: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 2 },
  label: { ...textStyle("bodySmall", "semibold") },
});
