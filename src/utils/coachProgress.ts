// Which steps of the guidance this installation has already shown. Only uninstalling clears it.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { coachKey, guidedSteps } from "./coachModel";

const done = new Set<string>();

export async function stepsGuided(screen: string, steps: string[]): Promise<ReadonlySet<string>> {
  try {
    guidedSteps(await AsyncStorage.getAllKeys(), screen, steps).forEach((s) => done.add(coachKey(screen, s)));
  } catch {
    return new Set(steps); // storage can't be read: better no guidance than the same one on every visit
  }
  return new Set(steps.filter((s) => done.has(coachKey(screen, s))));
}

export function markGuided(screen: string, steps: string[]) {
  for (const key of steps.map((s) => coachKey(screen, s))) {
    if (done.has(key)) continue;
    done.add(key);
    void AsyncStorage.setItem(key, "1").catch(() => {});
  }
}
