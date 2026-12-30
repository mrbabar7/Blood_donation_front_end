// Logging out, the same from everywhere: the question first, then the progress in the same
// dialog, then the guest page with the signed-in pages closed.
import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { useRouter } from "expo-router";
import AppModal from "../components/AppModal";
import { authApi } from "../api/auth";
import { useAuth } from "./AuthContext";
import { useLanguage } from "./LanguageContext";
import { resetTo } from "../navigation/stackReset";

const LogoutCtx = createContext<() => void>(() => {});

export function LogoutProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { signOut } = useAuth();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const leaving = useRef(false);

  const ask = useCallback(() => {
    if (leaving.current) return;
    setBusy(false);
    setOpen(true);
  }, []);

  // The dialog covers the whole screen until the session is gone, so nothing can be opened
  // while it is only half ended.
  const leave = async () => {
    if (leaving.current) return;
    leaving.current = true;
    setBusy(true);
    try {
      // Offline or refused: the person still leaves the account on this phone
      await authApi.logOut().catch(() => {});
      await signOut();
      resetTo(router, "/guest-home");
    } finally {
      leaving.current = false;
      setOpen(false);
    }
  };

  return (
    <LogoutCtx.Provider value={ask}>
      {children}
      <AppModal
        visible={open}
        busy={busy}
        onClose={() => setOpen(false)}
        tone={busy ? "primary" : "danger"}
        icon="log-out-outline"
        title={t(busy ? "loggingOutTitle" : "logOutAskTitle")}
        message={t(busy ? "loggingOutBody" : "logOutAskBody")}
        buttons={[
          { label: t("cancel"), variant: "outline" },
          { label: t("logOut"), variant: "danger", onPress: leave },
        ]}
      />
    </LogoutCtx.Provider>
  );
}

/** Opens the "Log out of your account?" question. */
export const useLogout = () => useContext(LogoutCtx);
