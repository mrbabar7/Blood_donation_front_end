import AsyncStorage from "@react-native-async-storage/async-storage";

// A "popup session" is one login session. It starts when the user signs in and ends when they sign
// out or their session expires (AuthContext calls startNewPopupSession() in each of those cases).
// It is stored on the device so it SURVIVES the app being killed and reopened — which is the whole
// point: a popup the user already closed must not come back just because the app was restarted.
// Signed-out guests have no login, so their session simply rolls over after 24 hours.
const KEY = "popup_session_v1";
const GUEST_MAX_AGE_MS = 24 * 60 * 60 * 1000;

type Session = { id: string; startedAt: number };
let cached: Session | null = null;

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function startNewPopupSession(): Promise<string> {
  cached = { id: makeId(), startedAt: Date.now() };
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(cached));
  } catch {
    // Non-fatal: the in-memory copy still works for this run.
  }
  return cached.id;
}

export async function getPopupSessionId(signedIn: boolean): Promise<string> {
  if (!cached) {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as Session) : null;
      if (parsed && typeof parsed.id === "string" && typeof parsed.startedAt === "number") cached = parsed;
    } catch {
      cached = null;
    }
  }
  if (!cached) return startNewPopupSession();
  if (!signedIn && Date.now() - cached.startedAt > GUEST_MAX_AGE_MS) return startNewPopupSession();
  return cached.id;
}
