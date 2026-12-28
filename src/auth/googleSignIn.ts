import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { authApi, googleAuthUrl } from "../api/auth";
import { newSignInSecret } from "./pkce";
import type { SignedIn } from "./useFinishSignIn";

let waiting = false;
/** True while the page that asked for Google sign-in is still going to finish it. */
export const googleSignInRunning = () => waiting;

/**
 * Opens Google and returns the new session, or null when the person closed the page or
 * said no there. Anything else that goes wrong is thrown.
 */
export async function signInWithGoogle(): Promise<SignedIn | null> {
  const { verifier, challenge } = newSignInSecret();
  const { url, redirectUri } = googleAuthUrl(challenge);
  waiting = true;
  try {
    const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);
    if (result.type !== "success") return null;
    const { code, error } = Linking.parse(result.url).queryParams ?? {};
    if (error === "cancelled") return null;
    if (typeof code !== "string" || !code) throw new Error("GOOGLE_SIGN_IN_FAILED");
    return (await authApi.exchangeGoogleCode(code, verifier)).data;
  } finally {
    waiting = false;
  }
}
