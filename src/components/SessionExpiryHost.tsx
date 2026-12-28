import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import AppModal from "./AppModal";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { setUnauthorizedHandler } from "../api/client";
import { goToLogin } from "../navigation/stackReset";

// Global session-expiry handler. Mounted once at the root (inside AuthProvider
// and LanguageProvider) so it works from any screen, including the dashboard
// on a cold start with a stale token. On the first 401 from an authenticated
// request it: clears the stored token + cached user and resets auth state
// (AuthContext.signOut), sends the user to /login, and shows a themed
// "Session Expired" modal over the login screen. The same happens when the server ends a
// session that was still waiting to be confirmed (see AuthContext).
export default function SessionExpiryHost() {
  const router = useRouter();
  const { token, unconfirmed, signOut } = useAuth();
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);

  // Refs so the handler registered with the API client never goes stale and
  // so a burst of parallel 401s (dashboard fires several calls at once)
  // produces exactly one modal and one logout.
  const session = !!token || !!unconfirmed;
  const sessionRef = useRef(session);
  const handlingRef = useRef(false);
  sessionRef.current = session;

  useEffect(() => {
    // A fresh login re-arms the handler for the next expiry.
    if (token) handlingRef.current = false;
  }, [token]);

  const handleExpired = useCallback(async () => {
    // Ignore 401s from requests that were in flight when the user logged out
    // themselves, or that arrive after we've already handled expiry.
    if (!sessionRef.current || handlingRef.current) return;
    handlingRef.current = true;
    try {
      await signOut();
    } finally {
      goToLogin(router);
      setVisible(true);
    }
  }, [signOut, router]);

  useEffect(() => {
    setUnauthorizedHandler(handleExpired);
    return () => setUnauthorizedHandler(null);
  }, [handleExpired]);

  return (
    <AppModal
      visible={visible}
      onClose={() => setVisible(false)}
      tone="warning"
      icon="lock-closed"
      title={t("sessionExpiredTitle")}
      message={t("sessionExpiredMessage")}
      buttons={[{ label: t("logIn"), variant: "primary", onPress: () => setVisible(false) }]}
    />
  );
}
