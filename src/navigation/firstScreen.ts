import { signedInStart, type WorkspaceMode } from "./workspaceStore";

export type StartState = {
  onboarded: boolean;
  /** The permissions step was finished on this phone. */
  permissionsDone: boolean;
  /** The app was opened by a call, which must not wait behind the permissions step. */
  fromCall: boolean;
  signedIn: boolean;
  mode: WorkspaceMode;
};

/** The screen that follows the splash. */
export function firstScreen({ onboarded, permissionsDone, fromCall, signedIn, mode }: StartState): string {
  if (!onboarded) return "/onboarding";
  if (!permissionsDone && !fromCall) return "/permissions";
  return signedIn ? signedInStart(mode) : "/guest-home";
}
