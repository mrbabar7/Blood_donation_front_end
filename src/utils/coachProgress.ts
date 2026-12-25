// Which screens this installation has already guided. Only uninstalling clears it.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { coachKey, wasGuided } from "./coachModel";

const done = new Set<string>();
const listeners = new Set<() => void>();

export async function isGuided(screen: string): Promise<boolean> {
  if (done.has(screen)) return true;
  try {
    const seen = wasGuided(await AsyncStorage.getAllKeys(), screen);
    if (seen) done.add(screen);
    return seen;
  } catch {
    return true; // storage can't be read: better no guidance than the same one on every visit
  }
}

export function markGuided(screens: string[]) {
  screens.forEach((s) => done.add(s));
  listeners.forEach((f) => f());
  screens.forEach((s) => void AsyncStorage.setItem(coachKey(s), "1").catch(() => {}));
}

export function onGuided(f: () => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}
