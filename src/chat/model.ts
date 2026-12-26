// The messages of a conversation as the screen shows them. Pure, so it is tested in Node.
// The server decides what is allowed and what is stored; this only keeps one correct
// copy of each message while pages, live events and unsent messages arrive in any order.
import type { ChatMessage, ChatRow, TimelineStep } from "../api/chats";
import { pktKey } from "../utils/lifecycleTime";

/** A message being sent from this phone, or one that failed. */
export type LocalMessage = ChatMessage & {
  local?: "sending" | "failed";
  /** 0 to 1 while a photo uploads. */
  progress?: number;
  file?: { uri: string; mimeType: string; width?: number; height?: number };
  live?: { minutes: number };
};

export const ms = (iso: string | null | undefined): number => {
  const t = iso ? Date.parse(iso) : 0;
  return Number.isNaN(t) ? 0 : t;
};
const idOf = (m: LocalMessage) => (m.clientId ? `c:${m.senderId}:${m.clientId}` : `i:${m.id}`);
const newestFirst = (a: LocalMessage, b: LocalMessage) => ms(b.createdAt) - ms(a.createdAt) || (b.id < a.id ? -1 : 1);

/** The later of two copies of one message. Ticks never go back and a deletion is final. */
function later(prev: LocalMessage, next: LocalMessage): LocalMessage {
  if (prev.local && !next.local) return next;
  if (!prev.local && next.local) return prev;
  if (prev.type === "deleted" && next.type !== "deleted") return prev;
  // An older copy (a slow page load) must not undo a newer edit
  if (ms(prev.editedAt) > ms(next.editedAt) && next.type !== "deleted") next = { ...next, text: prev.text, editedAt: prev.editedAt };
  return { ...prev, ...next, readAt: next.readAt ?? prev.readAt, deliveredAt: next.deliveredAt ?? prev.deliveredAt };
}

/** Newest first, one copy of each message. */
export function merge(current: LocalMessage[], incoming: LocalMessage[]): LocalMessage[] {
  const all = new Map<string, LocalMessage>();
  for (const m of [...current, ...incoming]) {
    const k = idOf(m);
    const prev = all.get(k);
    all.set(k, prev ? later(prev, m) : m);
  }
  const out = [...all.values()].sort(newestFirst);
  // A deleted original also leaves the replies that quote it
  const gone = new Set(out.filter((m) => m.type === "deleted").map((m) => m.id));
  return gone.size ? out.map((m) => (m.replyTo && !m.replyTo.deleted && gone.has(m.replyTo.id) ? { ...m, replyTo: { id: m.replyTo.id, deleted: true } } : m)) : out;
}

/**
 * The newest page from the server. A message the server no longer returns inside that
 * window was deleted for me or cleared on another device, so it goes too. Messages newer
 * than the page arrived while it was loading and stay.
 */
export function mergeNewestPage(current: LocalMessage[], page: ChatMessage[], hasMore: boolean): LocalMessage[] {
  const got = new Set(page.map((m) => m.id));
  const from = hasMore && page.length ? Math.min(...page.map((m) => ms(m.createdAt))) : 0;
  const to = page.length ? Math.max(...page.map((m) => ms(m.createdAt))) : 0;
  const keep = current.filter((m) => m.local || got.has(m.id) || ms(m.createdAt) < from || ms(m.createdAt) > to);
  return merge(page.length || hasMore ? keep : current.filter((m) => m.local), page);
}

/** Ticks of all my messages up to `at`. */
export function applyReceipt(list: LocalMessage[], type: "read" | "delivered", at: string): LocalMessage[] {
  return list.map((m) => {
    if (m.from === "them" || m.local || ms(m.createdAt) > ms(at)) return m;
    if (type === "read") return m.readAt ? m : { ...m, readAt: at, deliveredAt: m.deliveredAt ?? at };
    return m.deliveredAt ? m : { ...m, deliveredAt: at };
  });
}

export type Tick = "sending" | "failed" | "sent" | "delivered" | "read";
export const tickOf = (m: Pick<LocalMessage, "local" | "readAt" | "deliveredAt">): Tick => m.local ?? (m.readAt ? "read" : m.deliveredAt ? "delivered" : "sent");

export const canEdit = (m: LocalMessage, writable: boolean, now: number) => writable && m.from === "me" && !m.local && (m.type === "text" || m.type === "image") && ms(m.editableUntil) > now;
export const canDeleteForEveryone = (m: LocalMessage, now: number) => m.from === "me" && !m.local && m.type !== "deleted" && ms(m.deletableUntil) > now;

/** The cursor for messages older than everything loaded. */
export function olderCursor(list: LocalMessage[]): string | null {
  const oldest = [...list].reverse().find((m) => !m.local);
  return oldest ? `${ms(oldest.createdAt)}_${oldest.id}` : null;
}

export type Row =
  | { type: "message"; key: string; message: LocalMessage; /** The first of a run by one sender. */ first: boolean; last: boolean }
  | { type: "step"; key: string; status: string; at: string }
  | { type: "unread"; key: string; count: number }
  | { type: "day"; key: string; day: string };

const RUN_MS = 5 * 60 * 1000;

/**
 * Everything between the newest and the oldest loaded message, newest first (for an
 * inverted list): messages, the steps of the request, the "unread" line and one line per
 * day. Steps older than the loaded messages wait until those load, so none is misplaced.
 */
export function rowsOf(messages: LocalMessage[], steps: TimelineStep[], opts: { hasMore: boolean; unread?: { id: string; count: number } | null }): Row[] {
  const oldest = messages.length ? ms(messages[messages.length - 1].createdAt) : 0;
  const items: { at: number; row: Row }[] = [
    ...messages.map((message) => ({ at: ms(message.createdAt), row: { type: "message", key: message.clientId ? `c${message.clientId}` : message.id, message, first: true, last: true } as Row })),
    ...steps.filter((s) => !opts.hasMore || ms(s.at) >= oldest).map((s, i) => ({ at: ms(s.at), row: { type: "step", key: `s${i}${s.status}${s.at}`, status: s.status, at: s.at } as Row })),
  ]
    // Steps of the same moment keep the order they happened in
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => b.at - a.at || (a.row.type === "step" && b.row.type === "step" ? b.i - a.i : a.i - b.i));
  const joined = (a: (typeof items)[number] | undefined, b: (typeof items)[number] | undefined) =>
    !!a && !!b && a.row.type === "message" && b.row.type === "message" && a.row.message.senderId === b.row.message.senderId && Math.abs(a.at - b.at) < RUN_MS && pktKey(a.at) === pktKey(b.at);
  const out: Row[] = [];
  items.forEach((item, i) => {
    const { row } = item;
    out.push(row.type === "message" ? { ...row, last: !joined(items[i - 1], item), first: !joined(item, items[i + 1]) } : row);
    if (row.type === "message" && opts.unread && row.message.id === opts.unread.id) out.push({ type: "unread", key: "unread", count: opts.unread.count });
    const next = items[i + 1];
    if (!next || pktKey(next.at) !== pktKey(item.at)) out.push({ type: "day", key: `d${pktKey(item.at)}`, day: pktKey(item.at) });
  });
  return out;
}

/** One chip per emoji, most used first. */
export function reactionChips(m: Pick<ChatMessage, "reactions">, myId: string): { emoji: string; count: number; mine: boolean }[] {
  const by = new Map<string, { emoji: string; count: number; mine: boolean }>();
  for (const r of m.reactions) {
    const c = by.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
    c.count += 1;
    c.mine = c.mine || r.userId === myId;
    by.set(r.emoji, c);
  }
  return [...by.values()].sort((a, b) => b.count - a.count);
}

/** The words of a message in one line; `key` names a text when there are none. */
export function previewOf(m: { type: string; text: string }): { icon: "image-outline" | "location-outline" | "ban-outline" | null; key: string | null; text: string } {
  if (m.type === "deleted") return { icon: "ban-outline", key: "chatDeleted", text: "" };
  if (m.type === "image") return { icon: "image-outline", key: m.text ? null : "chatPhoto", text: m.text };
  if (m.type === "location") return { icon: "location-outline", key: m.text ? null : "chatLocation", text: m.text };
  return { icon: null, key: null, text: m.text };
}

// ---- the chat list -------------------------------------------------------------------

export const orderRows = (rows: ChatRow[]): ChatRow[] =>
  [...rows].sort((a, b) => Number(b.state.pinned) - Number(a.state.pinned) || ms(b.at) - ms(a.at) || (a.key < b.key ? 1 : -1));

/** Adds a page, keeping one row per conversation (a chat can move while pages load). */
export function addPage(rows: ChatRow[], page: ChatRow[]): ChatRow[] {
  const fresh = new Map(page.map((r) => [r.key, r]));
  return [...rows.filter((r) => !fresh.has(r.key)), ...page];
}

/** A live message on its row, before the server's own list arrives. Null: the row isn't loaded. */
export function applyMessage(rows: ChatRow[], key: string, m: ChatMessage, onScreen: boolean): ChatRow[] | null {
  const row = rows.find((r) => r.key === key);
  if (!row) return null;
  if (row.last?.id === m.id) return rows;
  const mine = m.from === "me";
  const next: ChatRow = {
    ...row,
    at: m.createdAt,
    unread: m.from === "them" && !onScreen ? row.unread + 1 : m.from === "them" ? row.unread : 0,
    last: { id: m.id, type: m.type, text: m.text, mine, at: m.createdAt, deliveredAt: m.deliveredAt, readAt: m.readAt },
  };
  return orderRows([next, ...rows.filter((r) => r.key !== key)]);
}
