const mem = new Map();
export default {
  async getItem(k) { return mem.has(k) ? mem.get(k) : null; },
  async setItem(k, v) { mem.set(k, v); },
  async removeItem(k) { mem.delete(k); },
  async multiRemove(keys) { keys.forEach((k) => mem.delete(k)); },
  async multiGet(keys) { return keys.map((k) => [k, mem.has(k) ? mem.get(k) : null]); },
  async getAllKeys() { return [...mem.keys()]; },
  __mem: mem,
};
