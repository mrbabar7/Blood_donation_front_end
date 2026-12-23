// Best-effort "is this facility open right now" from the free-text `timing`
// field facilities type in at registration ("24/7 Service Available",
// "Open 24 hours", "9:00 AM - 8:00 PM"). The backend stores no structured
// hours for blood banks / hospitals / ambulances, so anything that can't be parsed
// returns null and the UI just shows the raw text without claiming a state.
export type OpenStatus =
  | { kind: "always" }
  | { kind: "open"; endLabel: string; minsLeft: number }
  | { kind: "closed"; startLabel: string }
  | null;

const to24 = (h: number, m: number, ap: string) => {
  let hh = h % 12;
  if (ap.toLowerCase() === "pm") hh += 12;
  return hh * 60 + m;
};
const label = (h: number, m: number, ap: string) => `${h}:${String(m).padStart(2, "0")} ${ap.toUpperCase()}`;

const fmtMins = (mins: number) => {
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const ap = h24 >= 12 ? "PM" : "AM";
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return label(h, m, ap);
};

// Structured hours (open24h / openMinutes / closeMinutes) saved by the
// registration form win; free text is only the fallback for older listings.
export function getOpenStatus(
  timing: string | undefined,
  now: Date = new Date(),
  hours?: { open24h?: boolean; openMinutes?: number | null; closeMinutes?: number | null }
): OpenStatus {
  if (hours?.open24h) return { kind: "always" };
  if (typeof hours?.openMinutes === "number" && typeof hours?.closeMinutes === "number") {
    const start = hours.openMinutes;
    const end = hours.closeMinutes;
    const cur = now.getHours() * 60 + now.getMinutes();
    const open = end > start ? cur >= start && cur < end : cur >= start || cur < end;
    if (!open) return { kind: "closed", startLabel: fmtMins(start) };
    return { kind: "open", endLabel: fmtMins(end), minsLeft: end > cur ? end - cur : end + 1440 - cur };
  }
  if (!timing) return null;
  if (/24\s*(\/\s*7|hours?|hrs?)/i.test(timing)) return { kind: "always" };
  const m = timing.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (!m) return null;
  const endAp = m[6];
  const startAp = m[3] ?? endAp;
  const sh = Number(m[1]);
  const sm = Number(m[2] ?? 0);
  const eh = Number(m[4]);
  const em = Number(m[5] ?? 0);
  if (sh > 12 || eh > 12 || sh === 0 || eh === 0) return null;
  const start = to24(sh, sm, startAp);
  const end = to24(eh, em, endAp);
  const cur = now.getHours() * 60 + now.getMinutes();
  const open = end > start ? cur >= start && cur < end : cur >= start || cur < end;
  if (!open) return { kind: "closed", startLabel: label(sh, sm, startAp) };
  const minsLeft = end > cur ? end - cur : end + 1440 - cur;
  return { kind: "open", endLabel: label(eh, em, endAp), minsLeft };
}
