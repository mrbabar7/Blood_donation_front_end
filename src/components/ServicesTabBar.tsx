// The bar under the main pages in Other Services mode: Services, My requests, Chats, Profile.
import React from "react";
import { useRouter } from "expo-router";
import { useOrgText } from "../i18n/organizationTranslations";
import { useTabCounts } from "../hooks/useTabCounts";
import { useRole } from "../context/RoleContext";
import { useGuestLayout } from "./GuestLayout";
import BottomTabs from "../organizations/BottomTabs";

export const SERVICES_TABS = [
  { name: "services", icon: "home", label: "tabServices" },
  { name: "requests", icon: "list", label: "tabMyRequests" },
  { name: "chats", icon: "chat", label: "tabChats" },
  { name: "profile", icon: "person", label: "tabProfile" },
] as const;

export default function ServicesTabBar({ focusedName, onNavigate, refreshKey }: { focusedName: string | null; onNavigate: (name: string) => void; refreshKey?: unknown }) {
  const { t } = useOrgText();
  const { chats } = useTabCounts(refreshKey);
  return <BottomTabs testID="services-tab" active={focusedName} onOpen={onNavigate} tabs={SERVICES_TABS.map((x) => ({ id: x.name, icon: x.icon, label: t(x.label), unread: x.name === "chats" ? chats : 0 }))} />;
}

/** The same bar under a page opened from one of those tabs. Donors and seekers who get there
 *  another way, and visitors, don't see it: their own pages have another bar or none. */
export function ServicesPageBar({ from }: { from: (typeof SERVICES_TABS)[number]["name"] }) {
  const { mode } = useRole();
  const router = useRouter();
  const guest = useGuestLayout();
  if (guest || mode !== "services") return null;
  return <ServicesTabBar focusedName={from} onNavigate={(name) => router.dismissTo(`/(tabs)/${name}` as "/(tabs)/services")} />;
}
