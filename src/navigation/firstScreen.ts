import { signedInStart, type WorkspaceMode } from "./workspaceStore";

export type StartState = {
  onboarded: boolean;
  /** The permissions step was finished on this phone. */
  permissionsDone: boolean;
  /** The app was opened by a call, which must not wait behind the permissions step. */
  fromCall: boolean;
  signedIn: boolean;
  /** There is a saved session, but the server could not be asked whether it is still good. */
  unconfirmed?: boolean;
  mode: WorkspaceMode;
};

/** The screen that follows the splash. */
export function firstScreen({ onboarded, permissionsDone, fromCall, signedIn, unconfirmed, mode }: StartState): string {
  if (!onboarded) return "/onboarding";
  if (!permissionsDone && !fromCall) return "/permissions";
  if (unconfirmed) return "/offline";
  return signedIn ? signedInStart(mode) : "/guest-home";
}
