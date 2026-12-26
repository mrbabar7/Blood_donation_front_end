// The top of the screen holds one banner at a time. The chat banner and the notification
// banner both ask here first; the one that has to wait is told when the place is free.
type Owner = "chat" | "notice";

let holder: Owner | null = null;
const waiting = new Map<Owner, () => void>();

/** True when `owner` may show now. Otherwise `onFree` runs once, when the place is free. */
export function takeBannerSlot(owner: Owner, onFree: () => void): boolean {
  if (holder && holder !== owner) {
    waiting.set(owner, onFree);
    return false;
  }
  holder = owner;
  waiting.delete(owner);
  return true;
}

export function freeBannerSlot(owner: Owner) {
  waiting.delete(owner);
  if (holder !== owner) return;
  holder = null;
  const [next] = waiting;
  if (!next) return;
  waiting.delete(next[0]);
  next[1]();
}
