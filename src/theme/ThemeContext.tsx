import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { lightTheme, darkTheme, Theme } from "./tokens";

type ThemeMode = "auto" | "light" | "dark";
const THEME_KEY = "blood_donation_theme_mode";

const ThemeCtx = createContext<{
  theme: Theme;
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
}>({ theme: lightTheme, mode: "auto", setMode: () => {} });

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("auto");

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY).then((stored) => {
      if (stored === "light" || stored === "dark" || stored === "auto") setModeState(stored);
    });
  }, []);

  const setMode = (m: ThemeMode) => {
    setModeState(m);
    AsyncStorage.setItem(THEME_KEY, m).catch(() => {});
  };

  const resolved = mode === "auto" ? system ?? "light" : mode;
  const theme = resolved === "dark" ? darkTheme : lightTheme;
  const value = useMemo(() => ({ theme, mode, setMode }), [theme, mode]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
};

export const useAppTheme = () => useContext(ThemeCtx);
