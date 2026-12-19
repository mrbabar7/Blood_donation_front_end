const T = (globalThis.__t ??= {});
const mem = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export default {
  async getItem(k) { await sleep(T.storageDelay ?? 0); return mem.has(k) ? mem.get(k) : null; },
  async setItem(k, v) { mem.set(k, v); },
  async removeItem(k) { mem.delete(k); },
  __mem: mem,
};
