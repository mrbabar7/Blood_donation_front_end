import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import AppModal from "./AppModal";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";

// Layout shell for screens a signed-out visitor can browse (e.g. the Guest
// Directory flow under /guest/*). It deliberately renders NO authenticated
// chrome: no bottom tab bar, no side drawer, no Logout / My Requests / etc.
// It also owns the professional "Please log in to continue" prompt that guest
// screens raise when the visitor taps something that needs an account.

type GuestLayoutValue = { requireLogin: () => void };
const GuestLayoutCtx = createContext<GuestLayoutValue | null>(null);

// null outside <GuestLayout> — i.e. on every authenticated screen — so shared
// components can tell which mode they are rendered in.
export const useGuestLayout = () => useContext(GuestLayoutCtx);

export default function GuestLayout({ children }: { children: React.ReactNode }) {
  const d = useDesign();
  const router = useRouter();
  const { t } = useLanguage();
  const [promptOpen, setPromptOpen] = useState(false);

  const requireLogin = useCallback(() => setPromptOpen(true), []);
  const value = useMemo(() => ({ requireLogin }), [requireLogin]);

  return (
    <GuestLayoutCtx.Provider value={value}>
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>{children}</View>
      <AppModal
        visible={promptOpen}
        onClose={() => setPromptOpen(false)}
        tone="primary"
        icon="lock-closed"
        title={t("guestLoginPromptTitle")}
        message={t("guestLoginPromptBody")}
        buttons={[
          { label: t("cancel"), variant: "outline", onPress: () => setPromptOpen(false) },
          {
            label: t("logIn"),
            variant: "primary",
            onPress: () => {
              setPromptOpen(false);
              router.push("/login");
            },
          },
        ]}
      />
    </GuestLayoutCtx.Provider>
  );
}
