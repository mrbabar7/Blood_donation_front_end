// Chat notifications on Android. The native part (./android, pk.blooddonation.chats) receives the
// pushes and draws them by itself, also while the app is closed. The app only tells it what is on
// its screen and what was read. Does nothing on iPhones, which show ordinary notifications, and
// where the native part is missing (web, Expo Go).
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

/** Conversation key and the number of its push. */
export type ShownChats = Record<string, number>;

type Native = {
  screen(activeKey: string, bannerLive: boolean): void;
  read(key: string, at: number): void;
  shown(): ShownChats;
  drop(old: ShownChats): void;
  clear(): void;
  takeOpened(): string | null;
  addListener(name: "onOpened", listener: () => void): { remove(): void };
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<Native>("ChatNotifications") : null;

const ChatNotifications = {
  /** The conversation on the screen ("" for none), and whether the app shows its own message banner. */
  screen: (activeKey: string, bannerLive: boolean) => native?.screen(activeKey, bannerLive),
  /** `at`: read up to the message of this time. */
  read: (key: string, at: number) => native?.read(key, at),
  shown: (): ShownChats => native?.shown() ?? {},
  /** Removes these, except where a newer push has arrived since. */
  drop: (old: ShownChats) => native?.drop(old),
  clear: () => native?.clear(),
  /** The conversation whose notification was tapped, "" for the list, null for none. Each tap is given once. */
  takeOpened: () => native?.takeOpened() ?? null,
  onOpened: (listener: () => void) => void native?.addListener("onOpened", listener),
};
export default ChatNotifications;
