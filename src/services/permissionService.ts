// Central, reusable permission helper.
//
// Built only on modules this project already ships (expo-location,
// expo-image-picker, expo-notifications, expo-audio) so there is no new native
// dependency and nothing that could conflict with the current Expo prebuild /
// EAS setup.
//
// Status model (what feature screens should branch on):
//   granted      - usable right now
//   denied       - not granted, but the OS will still show the prompt again
//   blocked      - not granted and the OS will NOT prompt again; the user must
//                  change it in Settings (iOS after the first denial, Android
//                  after "Don't ask again")
//   undetermined - never asked yet
//   unavailable  - not possible on this platform/build (web, missing native
//                  module, device without the hardware)
//
// Nothing in here touches navigation or auth state.
import { Alert, AppState, AppStateStatus, Linking, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import * as Notifications from "expo-notifications";

export type PermissionType =
  | "notifications"
  | "location"
  | "camera"
  | "microphone"
  | "photos";

export type PermissionState =
  | "granted"
  | "denied"
  | "blocked"
  | "undetermined"
  | "unavailable";

export const HAS_ASKED_PERMISSIONS_KEY = "blood_donation_has_asked_permissions";

// Order of the first-run sequence: the most important for the product first
// (alerts + nearby donors), then the capture/call capabilities.
export const FIRST_RUN_PERMISSION_ORDER: PermissionType[] = [
  "notifications",
  "location",
  "camera",
  "microphone",
  "photos",
];

// Must match the channel SocketContext creates after login. Android 13+ only
// shows the notification prompt if at least one channel already exists, so the
// first-run flow has to create it before asking. Creating it again later with
// the same id is a harmless update.
const ANDROID_CHANNEL_ID = "high_importance_v1";

type ExpoPermissionResponse = {
  status: string;
  granted?: boolean;
  canAskAgain?: boolean;
};

const mapExpoResponse = (res: ExpoPermissionResponse): PermissionState => {
  if (res.granted || res.status === "granted") return "granted";
  if (res.status === "undetermined") return "undetermined";
  // status === "denied"
  return res.canAskAgain === false ? "blocked" : "denied";
};

// expo-audio is lazy-required (same pattern as ringtoneService.ts) so a build
// without it can never crash the permission flow.
const getAudioModule = (): any | null => {
  try {
    return require("expo-audio");
  } catch {
    return null;
  }
};

/** Permissions that make sense to ask for on this platform/build. */
export const getApplicablePermissions = (): PermissionType[] => {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return [];
  return FIRST_RUN_PERMISSION_ORDER.filter((p) => {
    if (p === "microphone") return !!getAudioModule();
    return true;
  });
};

/** Current state WITHOUT showing any system prompt. */
export const getPermissionStatus = async (type: PermissionType): Promise<PermissionState> => {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return "unavailable";
  try {
    switch (type) {
      case "location":
        return mapExpoResponse(await Location.getForegroundPermissionsAsync());
      case "camera":
        return mapExpoResponse(await ImagePicker.getCameraPermissionsAsync());
      case "photos":
        return mapExpoResponse(await ImagePicker.getMediaLibraryPermissionsAsync());
      case "notifications":
        return mapExpoResponse(await Notifications.getPermissionsAsync());
      case "microphone": {
        const audio = getAudioModule();
        if (!audio?.getRecordingPermissionsAsync) return "unavailable";
        return mapExpoResponse(await audio.getRecordingPermissionsAsync());
      }
    }
  } catch {
    return "unavailable";
  }
};

const requestNative = async (type: PermissionType): Promise<PermissionState> => {
  switch (type) {
    case "location":
      return mapExpoResponse(await Location.requestForegroundPermissionsAsync());
    case "camera":
      return mapExpoResponse(await ImagePicker.requestCameraPermissionsAsync());
    case "photos":
      return mapExpoResponse(await ImagePicker.requestMediaLibraryPermissionsAsync());
    case "notifications": {
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
          name: "Alerts",
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
        });
      }
      return mapExpoResponse(await Notifications.requestPermissionsAsync());
    }
    case "microphone": {
      const audio = getAudioModule();
      if (!audio?.requestRecordingPermissionsAsync) return "unavailable";
      return mapExpoResponse(await audio.requestRecordingPermissionsAsync());
    }
  }
};

/**
 * Returns the current state; if it is `undetermined` or `denied` (and the OS
 * will still prompt) it shows the system prompt and returns the result.
 * `blocked` is returned as-is, because the OS would ignore a request.
 */
export const checkAndRequestPermission = async (
  type: PermissionType
): Promise<PermissionState> => {
  const current = await getPermissionStatus(type);
  if (current === "granted" || current === "blocked" || current === "unavailable") {
    return current;
  }
  try {
    return await requestNative(type);
  } catch {
    return "unavailable";
  }
};

export const openAppSettings = () => {
  Linking.openSettings().catch(() => {});
};

/**
 * Drop-in guard for feature screens:
 *   if (!(await ensurePermission("location", {title, message}))) return;
 * - granted: resolves true
 * - denied/undetermined: shows the system prompt
 * - blocked (also covers "revoked later in Settings"): shows an alert with an
 *   "Open Settings" button instead of failing silently
 */
export const ensurePermission = async (
  type: PermissionType,
  copy?: { title: string; message: string; openSettings?: string; cancel?: string }
): Promise<boolean> => {
  const state = await checkAndRequestPermission(type);
  if (state === "granted") return true;
  if (state === "blocked" && copy) {
    Alert.alert(copy.title, copy.message, [
      { text: copy.cancel ?? "Cancel", style: "cancel" },
      { text: copy.openSettings ?? "Open Settings", onPress: openAppSettings },
    ]);
  }
  return false;
};

/** Calls back whenever the app returns to the foreground (e.g. from Settings). */
export const onAppForeground = (cb: () => void) => {
  const sub = AppState.addEventListener("change", (s: AppStateStatus) => {
    if (s === "active") cb();
  });
  return () => sub.remove();
};

export const getHasAskedPermissions = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(HAS_ASKED_PERMISSIONS_KEY)) === "true";
  } catch {
    // If storage fails, don't trap the user in the flow on every launch.
    return true;
  }
};

export const setHasAskedPermissions = async () => {
  try {
    await AsyncStorage.setItem(HAS_ASKED_PERMISSIONS_KEY, "true");
  } catch {}
};

/**
 * Buttons for an existing alert(title, message, buttons) call: Cancel plus
 * "Open Settings". Use only when the OS won't prompt again (canAskAgain ===
 * false), e.g. alert(title, body, res.canAskAgain === false ? openSettingsButtons(...) : undefined).
 */
export const openSettingsButtons = (cancelLabel: string, openSettingsLabel: string) => [
  { text: cancelLabel, style: "cancel" as const },
  { text: openSettingsLabel, onPress: openAppSettings },
];
