import React from "react";
import type { ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AppButton from "./AppButton";

type Props = {
  label: string;
  onPress: () => void | Promise<unknown>;
  variant?: "primary" | "outline" | "danger";
  loading?: boolean;
  /** Shown instead of `label` while loading (e.g. "Please wait…"). */
  loadingLabel?: string;
  disabled?: boolean;
  style?: ViewStyle;
  icon?: keyof typeof Ionicons.glyphMap;
};

/** AppButton under the names the dialogs and first-run screens use. */
export default function Button({ variant = "primary", loading = false, icon, ...rest }: Props) {
  return <AppButton {...rest} variant={variant === "danger" ? "red" : variant} isLoading={loading} ionIcon={icon} />;
}
