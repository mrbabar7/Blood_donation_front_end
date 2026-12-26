import { isServicesMode } from "../organizations/appMode";

// Signed-in and signed-out screens never share one back stack. Every move between the
// two sides (and every change of mode) goes through these helpers, which close all open
// screens first. A plain router.replace only swaps the top screen, so Android Back from
// Home could end on the guest page or the login page while still signed in.

type StackRouter = {
  canDismiss: () => boolean;
  dismissAll: () => void;
  replace: (href: any) => void;
  push: (href: any) => void;
};

/**
 * Closes every open screen and shows `href` as the only one. The router runs both steps
 * together, so the screen underneath is never drawn. `href` must be outside the group of
 * the screen that calls it (for example not one tab from another tab).
 */
export function resetTo(router: StackRouter, href: any): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace(href);
}

/** The login page with the guest page behind it, so Back never closes the app from here. */
export function goToLogin(router: StackRouter): void {
  resetTo(router, "/guest-home");
  router.push("/login");
}

/** Where a signed-in person starts: their services workspace, the mode choice, or Home. */
export async function signedInStart(role: string | null): Promise<string> {
  if (await isServicesMode()) return "/organization";
  return role ? "/(tabs)/home" : "/role-select";
}
