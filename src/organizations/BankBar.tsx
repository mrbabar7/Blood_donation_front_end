// The bar under the main pages of a blood bank: Today, requests, stock, messages and the
// rest. Each member sees the pages their roles allow. Other organizations have no bar.
import React from "react";
import { useRouter } from "expo-router";
import type { LineIconName } from "./BankKit";
import { useStockText } from "./BloodStockParts";
import BottomTabs from "./BottomTabs";
import { useMyOrg } from "./useMyOrg";
import { bankPages, permissionsAnywhere, type BankPage } from "./workspace";

const PAGES: Record<BankPage, { icon: LineIconName; label: string }> = {
  today: { icon: "home", label: "barToday" },
  requests: { icon: "list", label: "barRequests" },
  stock: { icon: "stock", label: "barStock" },
  messages: { icon: "chat", label: "barMessages" },
  more: { icon: "more", label: "barMore" },
};

export default function BankBar({ orgId, active, branchId }: { orgId: string; active: BankPage; branchId?: string | null }) {
  const { t } = useStockText();
  const router = useRouter();
  const org = useMyOrg(orgId);
  const pages = org?.type === "bloodbank" ? bankPages(permissionsAnywhere(org)) : [];
  if (!pages.length) return null;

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
