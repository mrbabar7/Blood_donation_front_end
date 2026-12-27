// What the blood bank finder and a bank's own page share.
import React, { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { useGuestLayout } from "../components/GuestLayout";
import { useLanguage } from "../context/LanguageContext";
import { timeAgo } from "../utils/timeAgo";
import { workspaceApi } from "../api/organizations";
import type { PublicBloodBank } from "../api/directory";
import { BankPill } from "./BankKit";
import { useStockText } from "./BloodStockParts";
import { availabilityOf } from "./finder";
import { can, permissionsAnywhere } from "./workspace";

const TONE = { ok: "good", warn: "amber", off: "plain" } as const;
export function AvailabilityPill({ value }: { value?: string | null }) {
  const { t } = useStockText();
  const a = availabilityOf(value);
  return <BankPill label={t(a.key)} tone={TONE[a.kind]} />;
}

/** "Counted 25 min ago", or that nobody has counted the stock yet. */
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
    /** `level` is what this bank shows for that blood, for the top of the form. */
    ask: (b: PublicBloodBank, { group, component, units = 1, level }: { group: string; component: string; units?: number; level?: string }) =>
      signedIn(() => router.push({ pathname: "/blood-request/new", params: { branchId: b.branchId, bankName: b.name, units, ...(group ? { group, component, ...(level ? { level } : {}) } : {}) } })),
    openStock: (b: PublicBloodBank) => router.push({ pathname: "/organization/stock/[orgId]", params: { orgId: b.organizationId, branchId: b.branchId } }),
    openBank: (b: PublicBloodBank, group: string, component: string, units = 1) =>
      router.push({ pathname: (guest ? "/guest/blood-bank/[id]" : "/blood-bank/[id]") as "/blood-bank/[id]", params: { id: b._id, units, ...(group ? { group, component } : {}) } }),
  };
}
