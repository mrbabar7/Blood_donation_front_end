// The donor contact limit as the app shows it. The server decides everything (100
// donors per user in any hour); this file only picks the words for its numbers.
// No imports, so tests run it directly in Node.

export type LcSendLimit = {
  limit: number;
  windowMinutes: number;
  used: number;
  remaining: number;
  /** When the next place is free again, and when all of them are. */
  nextFreeAt: string | null;
  resetsAt: string | null;
  /** When the donors asked about can all be contacted; null when they can now, or never at once. */
  availableAt: string | null;
};

export type LimitLine = { key: string; vars: Record<string, string | number> };
const line = (key: string, vars: LimitLine["vars"] = {}): LimitLine => ({ key, vars });

/**
 * What to show when the user wants to contact `needed` donors now.
 * `clock` writes an instant as a PKT time. `blocked`: the send would be refused, so the button is off and `lines` say what to do.
 */
export function sendLimitLook(q: LcSendLimit, needed: number, clock: (ms: number) => string): { blocked: boolean; full: boolean; percent: number; lines: LimitLine[] } {
  const { limit, used, remaining: left } = q;
  const time = (iso: string) => clock(Date.parse(iso));
  const blocked = needed > left;
  const full = left === 0;
  const percent = Math.min(100, Math.round((used / limit) * 100));
  const lines: LimitLine[] = [];
  if (needed > limit) lines.push(line("lc2LimitTooMany", { limit }));
  else if (blocked && !full) lines.push(line("lc2LimitShort", { n: needed, left }));
  else if (full) lines.push(line("lc2LimitFull", { limit }));
  if (blocked && q.availableAt) lines.push(needed > 1 ? line("lc2LimitAllFrom", { n: needed, when: time(q.availableAt) }) : line("lc2LimitAgainFrom", { when: time(q.availableAt) }));
  if (q.resetsAt && q.nextFreeAt) {
    // The time places start to free up was already said when it is also when the user can send
    const said = q.nextFreeAt === q.resetsAt || (blocked && q.availableAt === q.nextFreeAt);
    lines.push(said ? line("lc2LimitReset", { limit, when: time(q.resetsAt) }) : line("lc2LimitFrees", { limit, next: time(q.nextFreeAt), when: time(q.resetsAt) }));
  }
  if (!blocked) lines.push(line("lc2LimitRule"));
  return { blocked, full, percent, lines };
}

/** The refusal of a send because of the limit: its numbers, or null for any other error. */
export function limitRefusal(err: any): { sendLimit: LcSendLimit; requested: number } | null {
  const data = err?.response?.data;
  if (data?.code !== "SEND_LIMIT_REACHED" || !data.sendLimit) return null;
  return { sendLimit: data.sendLimit, requested: Number(data.requested) || 1 };
}

export const fillLine = (l: LimitLine, t: (key: string) => string): string =>
  Object.entries(l.vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), t(l.key));
