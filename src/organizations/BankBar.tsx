// The bar under the main pages of a blood bank: Today, requests, stock, messages and the
// rest. Each member sees the pages their roles allow. Other organizations have no bar.
import React, { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { workspaceApi } from "../api/organizations";
import type { LineIconName } from "./BankKit";
import { useStockText } from "./BloodStockParts";
import BottomTabs from "./BottomTabs";
import { bankPages, permissionsAnywhere, type BankPage } from "./workspace";

const PAGES: Record<BankPage, { icon: LineIconName; label: string }> = {
  today: { icon: "home", label: "barToday" },
  requests: { icon: "list", label: "barRequests" },
  stock: { icon: "stock", label: "barStock" },
  messages: { icon: "chat", label: "barMessages" },
  more: { icon: "more", label: "barMore" },
};
// The pages of each bank, kept so the bar doesn't blink between them.
const known = new Map<string, BankPage[]>();

export default function BankBar({ orgId, active, branchId }: { orgId: string; active: BankPage; branchId?: string | null }) {
  const { t } = useStockText();
  const router = useRouter();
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
  return <BottomTabs testID="bank-tab" active={active} onOpen={(id) => open(id as BankPage)} tabs={pages.map((id) => ({ id, icon: PAGES[id].icon, label: t(PAGES[id].label) }))} />;
}
