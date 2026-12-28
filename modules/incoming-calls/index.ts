// Native part of voice calls: rings, answers and rejects while the app is open, in the background
// or closed, and keeps a call running in the background. Android: ./android, iOS: ./ios.
// Everything here does nothing where the native part is missing (web, Expo Go).
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

/**
 * answered: accepted on the native screen, the app must take the call over (see takeAnswered)
 * hangup: End was pressed outside the app      over: a push said that the running call is over
 * muted, unmuted: iOS call screen              opened: the missed calls notification was tapped
 * token: iOS has a new push token
 */
export type NativeCallEvent = { event: "answered" | "hangup" | "over" | "muted" | "unmuted" | "opened" | "token"; callId: string };

export type PhoneStatus = {
  brand: "xiaomi" | "oppo" | "realme" | "vivo" | "infinix" | "tecno" | "samsung" | "huawei" | "other";
  notifications: boolean;
  /** The "Incoming calls" category is on, with sound and pop-up. */
  callChannel: boolean;
  fullScreen: boolean;
  /** Free of battery limits. */
  battery: boolean;
  /** This phone has its own switch for starting apps; no app can read it. */
  autoStart: boolean;
  /** Xiaomi: "Show on Lock screen" and pop-up permissions; no app can read them. */
  popups: boolean;
};
export type SettingsPage = "notifications" | "callChannel" | "fullScreen" | "battery" | "autoStart" | "popups" | "app";

type Native = {
  configure(api: string, urdu: boolean, dark: boolean): void;
  session(): string;
  signIn(session: string, key: string): boolean;
  signOut(): void;
  voipToken?(): string;
  showIncoming(id: string, name: string, photo: string, remainingMs: number): void;
  endIncoming(id: string, reason: string): void;
  takeAnswered(): string | null;
  takeOpened(): string | null;
  startOngoing(id: string, name: string, support: boolean): void;
  updateOngoing(id: string, name: string, connectedMs: number): void;
  stopOngoing(): void;
  clearMissed?(at: number): void;
  status?(): PhoneStatus;
  openSettings?(page: string): boolean;
  isLocked(): boolean;
  toBack(): boolean;
  addListener(name: "onCall", listener: (e: NativeCallEvent) => void): { remove(): void };
};

const native = Platform.OS === "web" ? null : requireOptionalNativeModule<Native>("IncomingCalls");

const IncomingCalls = {
  available: !!native,
  configure: (o: { api: string; urdu: boolean; dark: boolean }) => native?.configure(o.api, o.urdu, o.dark),
  /** The login session this phone rings for, or "" when it has no key for one. */
  session: () => native?.session() ?? "",
  signIn: (session: string, key: string) => native?.signIn(session, key) ?? false,
  signOut: () => native?.signOut(),
  voipToken: () => native?.voipToken?.() ?? "",
  showIncoming: (call: { id: string; name: string; photo: string; remainingMs: number }) => native?.showIncoming(call.id, call.name, call.photo, call.remainingMs),
  endIncoming: (id: string, reason: string) => native?.endIncoming(id, reason),
  takeAnswered: () => native?.takeAnswered() ?? null,
  takeOpened: () => native?.takeOpened() ?? null,
  /** Needs the microphone permission, and the app on screen. */
  startOngoing: (id: string, name: string, support: boolean) => native?.startOngoing(id, name, support),
  /** `connectedMs`: for how long the two have been talking. */
  updateOngoing: (id: string, name: string, connectedMs: number) => native?.updateOngoing(id, name, connectedMs),
  stopOngoing: () => native?.stopOngoing(),
  /** `at`: summaries up to this server time are seen. */
  clearMissed: (at: number) => native?.clearMissed?.(at),
  /** Android only. */
  status: (): PhoneStatus | null => native?.status?.() ?? null,
  openSettings: (page: SettingsPage) => native?.openSettings?.(page) ?? false,
  isLocked: () => native?.isLocked() ?? false,
  /** Android: back to where the person was, with the app still running. */
  toBack: () => native?.toBack() ?? false,
  listen: (listener: (e: NativeCallEvent) => void): (() => void) => {
    const sub = native?.addListener("onCall", listener);
    return () => sub?.remove();
  },
};
export default IncomingCalls;
