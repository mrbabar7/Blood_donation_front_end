// The secret this phone keeps while someone signs in with Google (RFC 7636, S256). Only its
// hash goes out with the first request, so a code caught by another app is of no use to it.
import { uuid } from "expo-modules-core";
import { sha256, base64Url } from "./sha256";

export type SignInSecret = { verifier: string; challenge: string };

/** Two random ids from the phone's secure generator: 244 random bits in 72 allowed characters. */
export function newSignInSecret(): SignInSecret {
  const verifier = `${uuid.v4()}${uuid.v4()}`;
  return { verifier, challenge: base64Url(sha256(verifier)) };
}
