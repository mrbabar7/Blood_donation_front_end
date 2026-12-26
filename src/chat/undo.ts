// "Chat cleared / Conversation deleted, Undo": offered for a few seconds wherever the
// person is, because deleting a conversation leaves its screen.
import { useSyncExternalStore } from "react";

const SHOWN_MS = 8000;
export type UndoOffer = { key: string; kind: "cleared" | "removed" };
let offer: UndoOffer | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(next: UndoOffer | null) {
  if (timer) clearTimeout(timer);
  timer = next ? setTimeout(() => set(null), SHOWN_MS) : null;
  offer = next;
  listeners.forEach((l) => l());
}
export const offerUndo = (key: string, kind: UndoOffer["kind"]) => set({ key, kind });
export const dropUndo = () => set(null);
export const useUndoOffer = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => offer,
    () => offer,
  );
