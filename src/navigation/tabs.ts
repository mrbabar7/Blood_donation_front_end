// The five tabs, the same in every mode. Donor and Seeker share one Home; Other Services has its own.
import type { WorkspaceMode } from "./workspaceStore";

export const TABS = [
  { id: "home", icon: "home", label: "tabHome" },
  { id: "requests", icon: "list", label: "tabRequests" },
  { id: "chats", icon: "chat", label: "tabChats" },
  { id: "calls", icon: "phone", label: "tabCalls" },
  { id: "profile", icon: "person", label: "tabProfile" },
] as const;

export type TabId = (typeof TABS)[number]["id"];
export type TabRoute = TabId | "services";

/** The page a tab opens. */
export const tabRoute = (id: TabId, mode: WorkspaceMode): TabRoute => (id === "home" && mode === "services" ? "services" : id);

/** The tab that stands for a page; none for pages without one, such as Notifications. */
export const activeTab = (route: string | null | undefined): TabId | null => (route === "services" ? "home" : (TABS.find((x) => x.id === route)?.id ?? null));
