// In-memory stand-in for expo-secure-store, used only by tests/sessionStorageCache.test.ts.
// Controlled through globalThis.__secure so a test can count reads, delay a read
// (to simulate a slow Keystore) and make the next read fail.
const ctl = (globalThis.__secure ??= { store: new Map(), reads: 0, writes: 0, deletes: 0, gate: null, failNextRead: false });

export async function getItemAsync(key) {
  ctl.reads++;
  if (ctl.failNextRead) {
    ctl.failNextRead = false;
    throw new Error("keystore locked");
  }
  const value = ctl.store.has(key) ? ctl.store.get(key) : null; // value as of the moment of the call
  if (ctl.gate) await ctl.gate;
  return value;
}
export async function setItemAsync(key, value) {
  ctl.writes++;
  ctl.store.set(key, value);
}
export async function deleteItemAsync(key) {
  ctl.deletes++;
  ctl.store.delete(key);
}
