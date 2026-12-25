import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra || {};

// Only a production build may fall back to the live server. A development or test
// build without EXPO_PUBLIC_API_URL gets an address that cannot be reached, which
// About > Connection shows, so testing never touches live data by accident.
const isTestBuild = __DEV__ || process.env.EXPO_PUBLIC_TEST_BUILD === "1";
const MISSING_TEST_URL = "https://expo-public-api-url-is-missing.invalid/api";

if (isTestBuild && !process.env.EXPO_PUBLIC_API_URL) {
  console.error("EXPO_PUBLIC_API_URL is not set. This test build will not connect to any server.");
}

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (isTestBuild
    ? MISSING_TEST_URL
    : (extra.apiUrl as string) || "https://blooddonation.pk/api");
export const API_URL_SOCKETS = process.env.EXPO_PUBLIC_API_URL_SOCKETS;
export const TURN_URL =
  process.env.EXPO_PUBLIC_TURN_URL || (extra.turnUrl as string) || "";

export const TURN_USERNAME =
  process.env.EXPO_PUBLIC_TURN_USERNAME || (extra.turnUsername as string) || "";

export const TURN_CREDENTIAL =
  process.env.EXPO_PUBLIC_TURN_CREDENTIAL ||
  (extra.turnCredential as string) ||
  "";
