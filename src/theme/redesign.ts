import { createContext, createElement, useContext, type ReactNode } from "react";
import { useAppTheme } from "./ThemeContext";
import type { Theme } from "./tokens";

const BloodBankColours = createContext(false);

/** Shared pieces inside this (the location form, lists, buttons) take the Blood Bank's maroon. */
export const InBloodBank = ({ children }: { children?: ReactNode }) => createElement(BloodBankColours.Provider, { value: true }, children);

export function useDesign() {
  const { theme } = useAppTheme();
  const bank = useContext(BloodBankColours);
  const d = coloursOf(theme);
  return bank ? { ...d, teal: d.garnetInk, tealTint: d.garnetTint, btn: d.garnet, btnPressed: "#6B122C", btnInk: "#FFFFFF" } : d;
}

// Colours measured directly from the redesign PDF (light mode is an exact
// match). Dark mode reuses the app's existing dark tokens so the theme switch
// keeps working.
function coloursOf(theme: Theme) {
  if (theme.mode === "dark") {
    return {
      dark: true,
      surface: theme.surface,
      ink: theme.textPrimary,
      text2: theme.textSecondary,
      muted: theme.textSecondary,
      border: theme.border,
      borderSoft: theme.border,
      canvasAlt: theme.surfaceAlt,
      teal: theme.primary,
      tealTint: theme.primary + "1A",
      garnet: "#8A1C3B", garnetInk: "#F2AFC0", garnetTint: "#8A1C3B4D",
      redTint: theme.accent + "26",
      red: theme.accent,
      indigo: theme.secondary,
      dot: theme.border,
      segment: theme.surfaceAlt,
      divider: theme.border,
      onTeal: theme.textInverse,
      stripeA: theme.surfaceAlt,
      stripeB: theme.surface,
      warnBg: "#3A2E12", warnBorder: "#5C4A1E", warnIcon: "#E0A040", warnText: "#F0D9A8",
      infoBg: theme.surfaceAlt, infoBorder: theme.border, infoIcon: theme.secondary, infoText: theme.textSecondary,
      okBg: "#12301F", okBorder: "#245A3B", okIcon: "#4CC38A", okText: "#BFE8D2",
      green: "#4CC38A", track: theme.border, amberTint: "#3A2E12", amber: "#E0A040", scrim: "rgba(0,0,0,0.6)", cardBg: theme.surfaceAlt,
      glow: theme.glow, buttonTop: theme.buttonTop, buttonBottom: theme.buttonBottom, buttonEdge: theme.buttonEdge,
      logoTop: theme.logoTop, logoBottom: theme.logoBottom, canvas: theme.bg,
      btn: "#5FD2AC", btnPressed: "#8FE3C6", btnInk: "#06231B", btnOff: "#26312F", btnOffInk: "#93AAA8",
      // The welcome card on Home
      heroCard: "#0E3B33", heroDeep: "#08261F", heroText: "#B9D8D0", heroPill: "#5FD2AC", heroPillInk: "#06231B",
      field: "#61726F", redPressed: "#F7A3B0", errorInk: "#F2A6B2",
    };
  }
  return {
    dark: false,
    surface: "#FFFFFF",
    ink: "#122C28",
    text2: "#546966",
    muted: "#5C736F",
    border: "#D3DEDA",
    borderSoft: "#DFE9E5",
    canvasAlt: "#F1FAF7",
    teal: "#0A7A66",
    tealTint: "#E3F5F0",
    // Blood Bank: the garnet of a blood bag. `garnetInk` is for text and lines on a surface.
    garnet: "#8A1C3B", garnetInk: "#8A1C3B", garnetTint: "#F9EBEF",
    redTint: "#FDECEF",
    red: "#C4223B",
    indigo: "#4A57C9",
    dot: "#BFCDC8",
    segment: "#F8FAF9",
    divider: "#E6EEEB",
    onTeal: "#FFFFFF",
    stripeA: "#F1FAF7",
    stripeB: "#E6F4EF",
    warnBg: "#FDF8EA", warnBorder: "#F0DFB0", warnIcon: "#9A6207", warnText: "#5C4508",
    infoBg: "#EEF0FC", infoBorder: "#D3D9F2", infoIcon: "#4A57C9", infoText: "#2C3872",
    okBg: "#E8F7F0", okBorder: "#BFE3D2", okIcon: "#0C785E", okText: "#0F5B3C",
    green: "#0C785E", track: "#DFE9E5", amberTint: "#FDF8EA", amber: "#9A6207", scrim: "rgba(16,32,28,0.6)", cardBg: "#F1FAF7",
    glow: "#D3F4ED", buttonTop: "#0A7A66", buttonBottom: "#0A7A66", buttonEdge: "#003B31",
    logoTop: "#2EC4AA", logoBottom: "#1EA891", canvas: "#F1FAF7",
    // Main buttons: normal, pressed and not ready. `field` is the outline of a text field.
    btn: "#0A7A66", btnPressed: "#075A4B", btnInk: "#FFFFFF", btnOff: "#DCE7E3", btnOffInk: "#5C736F",
    // The welcome card on Home
    heroCard: "#075A4B", heroDeep: "#054438", heroText: "#CFE9E2", heroPill: "#FFFFFF", heroPillInk: "#075A4B",
    field: "#93A8A2", redPressed: "#9E1830", errorInk: "#8C1226",
  };
}
