import { startNewPopupSession } from "../services/popupSession";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiClient, refreshSessionNow } from "../api/client";
import { AuthUser, authApi } from "../api/auth";
import { within } from "../utils/within";
import {
  getAccessToken,
  getRefreshToken,
  getKeepSignedIn,
  returnedFromPicker,
  getStoredUser,
  saveTokens,
  saveUser,
  setKeepSignedIn,
  clearKeepSignedIn,
  clearAllCredentials,
} from "../services/sessionStorage";

type SessionExtras = { refreshToken?: string; sessionExpiresAt?: string };

type AuthState = {
  booting: boolean;
  token: string | null;
  user: AuthUser | null;
  signIn: (
    token: string,
    user: AuthUser,
    keepSignedIn?: boolean,
    extras?: SessionExtras,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  // Patches the cached user (e.g. after Account Settings saves a new name or
  // email) so the rest of the app — like the Profile tab header — reflects
  // it immediately without requiring a fresh login.
  updateUser: (patch: Partial<AuthUser>) => Promise<void>;
};

const AuthCtx = createContext<AuthState>({
  booting: true,
  token: null,
  user: null,
  signIn: async () => {},
  signOut: async () => {},
  updateUser: async () => {},
});

/** How long the splash waits for the server before it opens the app with the saved session. */
const SESSION_CHECK_MS = 8000;

type Validation =
  | {
      status: "valid";
      userId: string;
      user: { name?: string; email?: string; profilePicture?: string };
    }
  | { status: "invalid" } // the backend says this session is over
  | { status: "offline" }; // couldn't ask; nothing is known

// Asks the BACKEND whether the stored session is still good (refreshing the
// access token first if needed). A local expiry timestamp never substitutes
// for this.
async function validateStoredSession(): Promise<Validation> {
  if (!(await getAccessToken())) {
    if (!(await getRefreshToken())) return { status: "invalid" };
    const outcome = await refreshSessionNow();
    if (outcome === "dead") return { status: "invalid" };
    if (outcome !== "ok") return { status: "offline" };
  }
  try {
    const res = await authApi.verifySession();
    const u = res.data?.user;
    if (!res.data?.success || !u) return { status: "invalid" };
    return { status: "valid", userId: String(u.userId ?? u.id), user: u };
  } catch (err: any) {
    // 401 here means the interceptor already tried (and failed) to refresh.
    if (err?.response?.status === 401 && !err?.refreshFailedTransiently)
      return { status: "invalid" };
    return { status: "offline" };
  }
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  // Set when session restoration has just received the profile photo from
  // GET /auth/verify (the same User document GET /user/profile reads), so the
  // one-time profile sync below would only repeat that request.
  const profileSyncedFor = useRef<string | null>(null);

  // ---- Session restoration ---------------------------------------------------
  // Protected screens stay behind `booting` until the stored session has been
  // validated with the backend (and refreshed if its access token expired), so
  // there is no login-screen flicker and no unauthorised flash.
  useEffect(() => {
    (async () => {
      try {
        // The four reads are independent, so they run together (this used to be
        // one SecureStore round trip for the flag followed by three more).
        const [keepFlag, storedToken, storedRefresh, storedUser] =
          await Promise.all([
            getKeepSignedIn(),
            getAccessToken(),
            getRefreshToken(),
            getStoredUser<AuthUser>(),
          ]);
        if (keepFlag === "0" && !(await returnedFromPicker())) {
          // "Keep me signed in" was un-ticked: the login only lasts until the app closes.
          // Whatever was just read is discarded; nothing is restored.
          await clearAllCredentials();
          await clearKeepSignedIn();
          await startNewPopupSession(); // "keep me signed in" off: each app launch is a new session
          return;
        }
        if (!(storedToken || storedRefresh)) return; // nothing stored: signed out

        // With a saved session, a server that is slow to answer counts as being offline. If it
        // still says the session is over, the API client reports that like at any other time.
        const v = await (storedToken
          ? within(SESSION_CHECK_MS, validateStoredSession(), { status: "offline" } as Validation)
          : validateStoredSession());
        if (v.status === "invalid") {
          await clearAllCredentials();
          await startNewPopupSession(); // stored session expired
          return;
        }
        const access = await getAccessToken(); // may have just been refreshed
        if (!access) return; // offline with only a refresh token: stay signed out, keep it for next start
        if (v.status === "valid") {
          const merged: AuthUser = {
            ...(storedUser ?? ({} as AuthUser)),
            userId: v.userId,
            name: v.user.name ?? storedUser?.name ?? "",
            email: v.user.email ?? storedUser?.email ?? "",
            profilePicture: v.user.profilePicture ?? storedUser?.profilePicture,
          };
          // Rewriting the identical profile into the Keystore on every cold start
          // is pure cost; only persist when something actually changed.
          const unchanged =
            !!storedUser &&
            storedUser.userId === merged.userId &&
            storedUser.name === merged.name &&
            storedUser.email === merged.email &&
            (storedUser.profilePicture ?? "") === (merged.profilePicture ?? "");
          if (!unchanged) await saveUser(merged);
          profileSyncedFor.current = access;
          setToken(access);
          setUser(merged);
        } else {
          // Offline: the backend can't be asked right now. Keep the cached
          // session; the first API call will validate it (and refresh/log out).
          setToken(access);
          if (storedUser) setUser(storedUser);
        }
      } catch {
        // Unreadable storage etc. => behave as signed out; never crash the app.
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  // The cached user (SecureStore) only holds what the login response carried.
  // Sessions that started before photos were returned, or a photo changed on
  // another device, would otherwise show initials until the next login — so
  // sync the canonical profilePicture from the backend once per session.
  useEffect(() => {
    if (!token) return;
    // Restoration already took the canonical photo from the backend (see above).
    if (profileSyncedFor.current === token) {
      profileSyncedFor.current = null;
      return;
    }
    let cancelled = false;
    apiClient
      .get("/user/profile")
      .then((res) => {
        const pic: string = res.data?.user?.profilePicture ?? "";
        if (cancelled) return;
        setUser((prev) => {
          if (!prev || (prev.profilePicture ?? "") === pic) return prev;
          const next = { ...prev, profilePicture: pic };
          saveUser(next);
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Stable identities: these only use state setters and module functions, so
  // consumers (e.g. SessionExpiryHost's effect on `signOut`) no longer re-run
  // whenever this provider re-renders.
  const signIn = useCallback(
    async (
      newToken: string,
      newUser: AuthUser,
      keepSignedIn: boolean = true,
      extras?: SessionExtras,
    ) => {
      await startNewPopupSession(); // a new login is a new popup session
      await setKeepSignedIn(keepSignedIn);
      await saveTokens({
        access: newToken,
        refresh: extras?.refreshToken ?? null,
        sessionExpiresAt: extras?.sessionExpiresAt ?? null,
      });
      await saveUser(newUser);
      setToken(newToken);
      setUser(newUser);
    },
    [],
  );

  // Local sign-out. Callers that want the server-side session revoked call
  // authApi.logOut() first (the existing logout buttons already do); this
  // clears every stored credential.
  const signOut = useCallback(async () => {
    await startNewPopupSession(); // logout / session expiry ends the popup session
    await clearAllCredentials();
    setToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback(async (patch: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      saveUser(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ booting, token, user, signIn, signOut, updateUser }),
    [booting, token, user, signIn, signOut, updateUser],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
};

export const useAuth = () => useContext(AuthCtx);
