// Help Chat messages in the shape the shared chat bubble draws. Pure, so it is tested in Node.
import type { SupportMessage } from "../api/support";
import { merge, ms, type LocalMessage } from "./model";

export const HELP_CHAT_MAX = 4000;
const KEY = "support";

const base = (over: Pick<LocalMessage, "id" | "clientId" | "senderId" | "senderName" | "from" | "text" | "createdAt"> & Partial<LocalMessage>): LocalMessage => ({
  key: KEY, senderRole: null, type: "text", image: null, location: null, replyTo: null, reactions: [], deliveredAt: null, readAt: null, editedAt: null, ...over,
});

export const fromServer = (m: SupportMessage, myId: string): LocalMessage => {
  const mine = m.senderType === "user";
  return base({
    id: m._id, clientId: m.clientId ?? null, text: m.text, createdAt: m.createdAt, readAt: m.readAt ?? null, senderName: m.senderName,
    ...(mine ? { from: "me" as const, senderId: myId } : { from: "them" as const, senderId: `${KEY}:${m.senderName}`, senderRole: KEY }),
  });
};

/** A message on its way, placed after everything on screen even when the phone's clock is behind. */
export const sending = (text: string, clientId: string, myId: string, list: LocalMessage[], now: number): LocalMessage =>
  base({ id: `local-${clientId}`, clientId, senderId: myId, senderName: "", from: "me", text, createdAt: new Date(Math.max(now, ms(list[0]?.createdAt) + 1)).toISOString(), local: "sending" });

export const mark = (list: LocalMessage[], clientId: string, local: "sending" | "failed"): LocalMessage[] =>
  list.map((m) => (m.local && m.clientId === clientId ? { ...m, local } : m));

/** The stored copy takes the place of the one that was being sent, also from a server that doesn't return the clientId. */
export const stored = (list: LocalMessage[], clientId: string, m: LocalMessage): LocalMessage[] =>
  merge(list.filter((x) => !(x.local && x.clientId === clientId)), [{ ...m, clientId }]);

/** Who from the team wrote last. */
export const agentOf = (list: LocalMessage[]): string => list.find((m) => m.from === "them")?.senderName ?? "";
