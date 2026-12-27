import AsyncStorage from "@react-native-async-storage/async-storage";

// One account has three modes on this phone: Donor, Seeker and Other Services (the
// person's organization workspace). The mode is remembered per account, so signing out or
// sharing a phone never mixes two people's choices. It only decides what is shown. What a
// person may do is always decided by the server.
export type UserRole = "donor" | "seeker" | null;
export type WorkspaceMode = "donor" | "seeker" | "services" | null;

/** `role` stays saved while `services` is on, so leaving Other Services returns to it. */
export type Workspace = { role: UserRole; services: boolean };

export const NO_WORKSPACE: Workspace = { role: null, services: false };

const accountKey = (userId: string) => `blood_donation_workspace:${userId}`;
// Shared by everyone on the phone. Holds the choice a guest makes before logging in, and
// what app versions before the per-account memory saved for the signed-in person.
const SHARED_ROLE_KEY = "blood_donation_role";
const SHARED_SERVICES_KEY = "blood_donation_services_mode";

const asRole = (v: unknown): UserRole => (v === "donor" || v === "seeker" ? v : null);

/** Old addresses of the Other Services home, still sent by the server. */
export const currentLink = (link: string): string => (/^\/(organization|directories)(\?|$)/.test(link) ? "/(tabs)/services" : link);

export const modeOf = (w: Workspace): WorkspaceMode => (w.services ? "services" : w.role);

export const withMode = (w: Workspace, mode: WorkspaceMode): Workspace =>
  mode === "services" ? { ...w, services: true } : { role: mode, services: false };

/** The screen a signed-in person starts on. */
export const signedInStart = (mode: WorkspaceMode): string =>
  mode === "services" ? "/(tabs)/services" : mode ? "/(tabs)/home" : "/role-select";

async function readShared(): Promise<Workspace> {
  try {
    const [role, services] = await Promise.all([
      AsyncStorage.getItem(SHARED_ROLE_KEY),
      AsyncStorage.getItem(SHARED_SERVICES_KEY),
    ]);
    return { role: asRole(role), services: services === "1" };
  } catch {
    return NO_WORKSPACE;
  }
}

async function readAccount(userId: string): Promise<Workspace> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(accountKey(userId))) || "{}");
    return { role: asRole(saved?.role), services: saved?.services === true };
  } catch {
    return NO_WORKSPACE;
  }
}

export async function saveWorkspace(userId: string | null, w: Workspace): Promise<void> {
  if (userId) return AsyncStorage.setItem(accountKey(userId), JSON.stringify(w));
  if (w.role) await AsyncStorage.setItem(SHARED_ROLE_KEY, w.role);
  else await AsyncStorage.removeItem(SHARED_ROLE_KEY);
  if (w.services) await AsyncStorage.setItem(SHARED_SERVICES_KEY, "1");
  else await AsyncStorage.removeItem(SHARED_SERVICES_KEY);
}

/** Reads the workspace; a shared choice moves into the account the first time it signs in. */
export async function loadWorkspace(userId: string | null): Promise<Workspace> {
  const shared = await readShared();
  if (!userId) return shared;
  const saved = await readAccount(userId);
  if (!modeOf(shared)) return saved;
  const merged = withMode({ role: shared.role ?? saved.role, services: false }, modeOf(shared));
  try {
    await saveWorkspace(userId, merged);
    await saveWorkspace(null, NO_WORKSPACE);
  } catch {
    // Not saved: the choice still works now and moves over at the next start.
  }
  return merged;
}

/**
 * Where a person goes right after logging in: back to the mode this account last used here.
 * A new account, or one that just picked a side as a guest, confirms on the choice page.
 * Call it before signIn, which moves the guest's choice into the account.
 */
export async function loginStart(userId?: string | null): Promise<string> {
  if (!userId || modeOf(await readShared())) return "/role-select";
  return signedInStart(modeOf(await readAccount(String(userId))));
}

/** After the account is deleted, nothing about it stays on the phone. */
export async function forgetWorkspace(userId?: string | null): Promise<void> {
  if (!userId) return;
  try {
    await AsyncStorage.removeItem(accountKey(String(userId)));
  } catch {
    // Only a display choice is left behind.
  }
}
