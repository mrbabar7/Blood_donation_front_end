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

type StackState = { type?: string; key: string; index?: number; routes: { name: string; state?: any }[] };
type NavigationRef = { getRootState: () => any; dispatch: (action: any) => void };

/** True when pages are open above the first screen. */
export function hasScreensAbove(navigation: Pick<NavigationRef, "getRootState">): boolean {
  let state: StackState | undefined = navigation.getRootState();
  while (state) {
    if (state.type === "stack" && state.routes.length > 1) return true;
    state = state.routes[state.index ?? 0]?.state;
  }
  return false;
}

/** Closes the screens behind the current one and keeps the current one as it is. */
export function closeScreensBelow(navigation: NavigationRef): void {
  let state: StackState | undefined = navigation.getRootState();
  while (state && !(state.type === "stack" && state.routes.length > 1)) state = state.routes[state.index ?? 0]?.state;
  if (!state) return;
  const top = state.routes[state.index ?? state.routes.length - 1];
  navigation.dispatch({ type: "RESET", target: state.key, payload: { ...state, index: 0, routes: [top] } });
}
