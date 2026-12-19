import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra || {};

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (extra.apiUrl as string) ||
  "https://blooddonation.pk/api";
export const API_URL_SOCKETS = process.env.EXPO_PUBLIC_API_URL_SOCKETS;
export const TURN_URL =
  process.env.EXPO_PUBLIC_TURN_URL || (extra.turnUrl as string) || "";

export const TURN_USERNAME =
  process.env.EXPO_PUBLIC_TURN_USERNAME || (extra.turnUsername as string) || "";

export const TURN_CREDENTIAL =
  process.env.EXPO_PUBLIC_TURN_CREDENTIAL ||
  (extra.turnCredential as string) ||
  "";
