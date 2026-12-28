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
import { AppState } from "react-native";
import { apiClient, refreshSessionNow, reportSessionEnded } from "../api/client";
import { AuthUser, authApi } from "../api/auth";
import { within } from "../utils/within";
import {
  getAccessToken,
  getRefreshToken,
  getKeepSignedIn,
  getSessionTimeLeft,
  returnedFromPicker,
  getStoredUser,
  saveTokens,
  saveUser,
  setKeepSignedIn,
  clearKeepSignedIn,
  clearAllCredentials,
} from "../services/sessionStorage";

type SessionExtras = { refreshToken?: string; sessionExpiresAt?: string };

export type Unconfirmed = "offline" | "expired" | null;

type AuthState = {
  booting: boolean;
  token: string | null;
  user: AuthUser | null;
  /**
   * There is a saved session, but the server could not be asked whether it is still good.
   * `token` and `user` are then null, so nothing of the account opens; the offline page
   * shows instead. "expired": by this phone's clock the session is over as well.
   */
  unconfirmed: Unconfirmed;
  /** Asks the server now. Says whether it answered. */
  confirmSession: () => Promise<boolean>;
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
  unconfirmed: null,
  confirmSession: async () => false,
  signIn: async () => {},
  signOut: async () => {},
  updateUser: async () => {},
});

/** How long the splash waits for the server before the offline page opens. */
const SESSION_CHECK_MS = 8000;
/** The offline page asks again after these waits, the last one repeated. */
const RETRY_MS = [3000, 6000, 12000, 30000];
/** How often an open app looks whether its session has run out. */
const EXPIRY_LOOK_MS = 60 * 60 * 1000;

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
    if (res.data?.success === false) return { status: "invalid" };
    if (!u) return { status: "offline" }; // not our server's answer (a Wi-Fi sign-in page)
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

  const [unconfirmed, setUnconfirmed] = useState<Unconfirmed>(null);

  // The same as the state above, readable at once by work that finishes later.
  const open = useRef(false); // signed in with a session the server confirmed
  const waiting = useRef(false); // `unconfirmed` is set
  const login = useRef(0); // changes when someone is signed in or out
  const checking = useRef<Promise<Validation["status"]> | null>(null);

  // Local sign-out. Callers that want the server-side session revoked call
  // authApi.logOut() first (the existing logout buttons already do); this
  // clears every stored credential.
  const signOut = useCallback(async () => {
    login.current++;
    open.current = false;
    waiting.current = false;
    await startNewPopupSession(); // logout / session expiry ends the popup session
    await clearAllCredentials();
    setToken(null);
    setUser(null);
    setUnconfirmed(null);
  }, []);

  /**
   * Closes the account but keeps the saved session, until the server says whether it is good.
   * `at` is `login` from before the server was asked: a later answer or sign-out wins.
   */
  const closeUntilConfirmed = useCallback(async (at: number) => {
    const left = await getSessionTimeLeft();
    if (at !== login.current) return;
    open.current = false;
    waiting.current = true;
    setToken(null);
    setUser(null);
    setUnconfirmed(left !== null && left <= 0 ? "expired" : "offline");
  }, []);

  // Asks the server about the stored session and acts on the answer, also when that comes
  // after the splash stopped waiting. One question at a time.
  const checkSession = useCallback((): Promise<Validation["status"]> => {
    const run = async (): Promise<Validation["status"]> => {
      const at = login.current;
      const v = await validateStoredSession();
      if (at !== login.current) return "offline"; // signed in or out meanwhile: not about this session
      if (v.status === "invalid") {
        if (open.current || waiting.current) reportSessionEnded(); // the login page, and why
        await signOut();
        return "invalid";
      }
      if (v.status === "offline" || open.current) return v.status;
      const [access, storedUser] = await Promise.all([
        getAccessToken(), // may have just been refreshed
        getStoredUser<AuthUser>(),
      ]);
      if (at !== login.current) return "offline";
      if (!access) return "offline";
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
      login.current++;
      open.current = true;
      waiting.current = false;
      profileSyncedFor.current = access;
      setToken(access);
      setUser(merged);
      setUnconfirmed(null);
      if (!unchanged) await saveUser(merged).catch(() => {});
      return "valid";
    };
    checking.current ??= run().finally(() => {
      checking.current = null;
    });
    return checking.current;
  }, [signOut]);

  // ---- Session restoration ---------------------------------------------------
  // Protected screens stay behind `booting` until the stored session has been
  // validated with the backend (and refreshed if its access token expired), so
  // there is no login-screen flicker and no unauthorised flash. When the backend
  // can't be reached the account stays closed (`unconfirmed`), whatever is stored.
  useEffect(() => {
    (async () => {
      try {
        // The reads are independent, so they run together (this used to be
        // one SecureStore round trip after the other).
        const [keepFlag, storedToken, storedRefresh] = await Promise.all([
          getKeepSignedIn(),
          getAccessToken(),
          getRefreshToken(),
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

        // A server that is slow to answer counts as being offline until it does answer.
        const at = login.current;
        const status = await within(SESSION_CHECK_MS, checkSession(), "offline");
        if (status === "offline") await closeUntilConfirmed(at);
      } catch {
        // Unreadable storage etc. => behave as signed out; never crash the app.
      } finally {
        setBooting(false);
      }
    })();
  }, [checkSession, closeUntilConfirmed]);

  const confirmSession = useCallback(
    async () => (await within(SESSION_CHECK_MS, checkSession(), "offline").catch(() => "offline")) !== "offline",
    [checkSession],
  );

  // Back online: keep asking while the offline page is up, and at once when the app is opened again.
  useEffect(() => {
    if (!unconfirmed) return;
    let stopped = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      clearTimeout(timer);
      if (stopped || AppState.currentState === "background") return;
      timer = setTimeout(ask, RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)]);
    };
    const ask = () => void confirmSession().then(next);
    next();
    const sub = AppState.addEventListener("change", (state) => {
      clearTimeout(timer);
      if (state !== "active") return;
      tries = 0;
      ask();
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      sub.remove();
    };
  }, [unconfirmed, confirmSession]);

  // An app that stays open past the end of its session closes the account too, unless the
  // server says it is still good (this phone's clock can be wrong). Losing the connection
  // before that changes nothing: the server confirmed this session.
  const signedIn = !!token;
  useEffect(() => {
    if (!signedIn) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      clearTimeout(timer);
      const left = await getSessionTimeLeft();
      if (stopped || left === null) return;
      const at = login.current;
      if (left > 0) timer = setTimeout(look, Math.min(left, EXPIRY_LOOK_MS));
      else if (!(await confirmSession()) && !stopped) await closeUntilConfirmed(at);
    };
    void look();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void look();
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      sub.remove();
    };
  }, [signedIn, confirmSession, closeUntilConfirmed]);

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
      login.current++;
      await startNewPopupSession(); // a new login is a new popup session
      await setKeepSignedIn(keepSignedIn);
      await saveTokens({
        access: newToken,
        refresh: extras?.refreshToken ?? null,
        sessionExpiresAt: extras?.sessionExpiresAt ?? null,
      });
      await saveUser(newUser);
      open.current = true;
      waiting.current = false;
      setToken(newToken);
      setUser(newUser);
      setUnconfirmed(null);
    },
    [],
  );

  const updateUser = useCallback(async (patch: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      saveUser(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ booting, token, user, unconfirmed, confirmSession, signIn, signOut, updateUser }),
    [booting, token, user, unconfirmed, confirmSession, signIn, signOut, updateUser],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
};

export const useAuth = () => useContext(AuthCtx);
