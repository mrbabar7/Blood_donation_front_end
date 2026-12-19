import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "pending_email_request_link_v1";
const OBJECT_ID = /^[a-f0-9]{24}$/i;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const listeners = new Set<() => void>();

export function parseEmailRequestUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const isWebsite = url.protocol === "https:" && url.hostname.toLowerCase() === "blooddonation.pk";
    const isAppScheme = url.protocol === "blooddonation:";
    if (!isWebsite && !isAppScheme) return null;
    let path = url.pathname || "";
    if (isAppScheme) path = `/${url.host}${path}`.replace(/^\/+/g, "/");
    const match = path.match(/^\/requests\/([a-f0-9]{24})\/?$/i);
    return match && OBJECT_ID.test(match[1]) ? match[1] : null;
  } catch {
    const value = String(raw);
    if (!/^https:\/\/blooddonation\.pk\//i.test(value) && !/^blooddonation:\/\//i.test(value)) return null;
    const match = value.match(/(?:^|\/)requests\/([a-f0-9]{24})(?:[/?#]|$)/i);
    return match ? match[1] : null;
  }
}

export async function queueEmailRequestId(requestId: string): Promise<void> {
  if (!OBJECT_ID.test(String(requestId || ""))) return;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ requestId, createdAt: Date.now() }));
    listeners.forEach((listener) => listener());
  } catch (error) {
    console.warn("[email-request-link] could not persist request link", error);
  }
}

export async function readPendingEmailRequestId(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const item = JSON.parse(raw);
    if (!OBJECT_ID.test(String(item?.requestId || "")) || !Number.isFinite(item?.createdAt) || Date.now() - item.createdAt > MAX_AGE_MS) {
      await AsyncStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return item.requestId;
  } catch { return null; }
}

export async function clearPendingEmailRequestId(expectedId?: string): Promise<void> {
  try {
    if (expectedId) {
      const current = await readPendingEmailRequestId();
      if (current && current !== expectedId) return;
    }
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {}
}

export function subscribeEmailRequestLinks(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
