import { useCallback } from "react";
import { useRouter } from "expo-router";
import type { AuthUser } from "../api/auth";
import { useAuth } from "../context/AuthContext";
import { resetTo } from "../navigation/stackReset";
import { loginStart } from "../navigation/workspaceStore";

export type SignedIn = { token: string; user: AuthUser; refreshToken?: string; sessionExpiresAt?: string };

/** The last step of every way to sign in: keeps the session and opens the person's own start page. */
export function useFinishSignIn() {
  const router = useRouter();
  const { signIn } = useAuth();
  return useCallback(
    async ({ token, user, refreshToken, sessionExpiresAt }: SignedIn, keep = true) => {
      // Asked first, because signing in moves a guest's choice into the account
      const start = await loginStart(user?.userId);
      await signIn(token, user, keep, { refreshToken, sessionExpiresAt });
      resetTo(router, start);
    },
    [router, signIn],
  );
}
