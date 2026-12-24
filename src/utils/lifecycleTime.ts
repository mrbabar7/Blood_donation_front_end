// Dates, times and time left of the Request Lifecycle, in English and Urdu.
// Every date and time is shown in Pakistan time (PKT, UTC+5, no daylight saving),
// whatever the phone's own time zone is, because every deadline is a PKT deadline.
// Names are written out here instead of using toLocaleString, so the same text shows
// on every Android version. Digits stay 0-9 in Urdu, as in the rest of the app.
// No imports, so tests run it directly in Node.

export type Lang = "en" | "ur";

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const PKT = 5 * 60 * MIN;

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_UR = ["جنوری", "فروری", "مارچ", "اپریل", "مئی", "جون", "جولائی", "اگست", "ستمبر", "اکتوبر", "نومبر", "دسمبر"];
// Sunday first, as Date.getUTCDay() counts
const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAYS_UR = ["اتوار", "پیر", "منگل", "بدھ", "جمعرات", "جمعہ", "ہفتہ"];

/** The app language as one of the two this file knows. */
export const lang = (language: string | undefined | null): Lang => (language === "ur" ? "ur" : "en");

const comma = (l: Lang) => (l === "ur" ? "، " : ", ");
const pad = (n: number) => String(n).padStart(2, "0");
const monthShort = (index: number, l: Lang) => (l === "ur" ? MONTHS_UR[index] : MONTHS_EN[index].slice(0, 3));
const keyDate = (key: string) => new Date(`${key}T00:00:00Z`);

/** The PKT calendar day of an instant, as YYYY-MM-DD. */
export const pktKey = (ms: number) => new Date(ms + PKT).toISOString().slice(0, 10);

/** "January 2026" / "جنوری 2026" (calendar header). */
export const monthTitle = (year: number, month: number, l: Lang = "en") => `${(l === "ur" ? MONTHS_UR : MONTHS_EN)[month - 1]} ${year}`;

/** Calendar column heads, Monday first. */
export const weekHeads = (l: Lang = "en") => [1, 2, 3, 4, 5, 6, 0].map((i) => (l === "ur" ? DAYS_UR[i] : DAYS_EN[i].slice(0, 2)));

/** "7 Jan" / "7 جنوری" for a YYYY-MM-DD key. */
export function dayMonth(key: string, l: Lang = "en"): string {
  const d = keyDate(key);
  return `${d.getUTCDate()} ${monthShort(d.getUTCMonth(), l)}`;
}

/** "Wed 7 Jan" / "بدھ 7 جنوری" for a YYYY-MM-DD key. */
export function shortDay(key: string, l: Lang = "en"): string {
  const wd = keyDate(key).getUTCDay();
  return `${l === "ur" ? DAYS_UR[wd] : DAYS_EN[wd].slice(0, 3)} ${dayMonth(key, l)}`;
}

/** "Wednesday 7 January 2026", read out by a screen reader on a calendar day. */
export function longDay(key: string, l: Lang = "en"): string {
  const d = keyDate(key);
  return `${(l === "ur" ? DAYS_UR : DAYS_EN)[d.getUTCDay()]} ${d.getUTCDate()} ${monthTitle(d.getUTCFullYear(), d.getUTCMonth() + 1, l)}`;
}

/** "18:05": the PKT clock time of an instant. */
export function pktClock(ms: number): string {
  const d = new Date(ms + PKT);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** "7 Jan, 18:05". A day end reads "24:00" of the day that ends, not 00:00 of the next. */
export function pktLabel(iso: string, l: Lang = "en"): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  if ((ms + PKT) % DAY === 0) return `${dayMonth(pktKey(ms - 1), l)}${comma(l)}24:00`;
  return `${dayMonth(pktKey(ms), l)}${comma(l)}${pktClock(ms)}`;
}

/** "7 Jan 2026" for an instant; "" when there is none. */
export function pktDate(iso: string | null | undefined, l: Lang = "en"): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(ms)) return "";
  const key = pktKey(ms);
  return `${dayMonth(key, l)} ${key.slice(0, 4)}`;
}

/** "7 Jan 2026, 18:05" for an instant; "" when there is none. */
export function pktDateTime(iso: string | null | undefined, l: Lang = "en"): string {
  const date = pktDate(iso, l);
  return date ? `${date}${comma(l)}${pktClock(Date.parse(String(iso)))}` : "";
}

/** The same instant as a start: "7 Jan, 00:00" where pktLabel says "6 Jan, 24:00". For "Choose opens" and "Cutoff" (UI/UX I). */
export function pktStart(iso: string, l: Lang = "en"): string {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? `${dayMonth(pktKey(ms), l)}${comma(l)}${pktClock(ms)}` : "";
}

// Keeps an Urdu phrase that begins with a number in place after Latin text such as "PKT"
const RLM = "\u200F";

/** "2d 4h", "7h 20m", "45m", "<1m"; in Urdu "2 دن 4 گھنٹے". */
export function formatLeft(ms: number, l: Lang = "en"): string {
  return l === "ur" ? RLM + leftText(ms, l) : leftText(ms, l);
}

function leftText(ms: number, l: Lang): string {
  const m = Math.floor(Math.max(0, ms) / MIN);
  if (m < 1) return l === "ur" ? "1 منٹ سے کم" : "<1m";
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  const days = l === "ur" ? `${d} دن` : `${d}d`;
  const hours = l === "ur" ? `${h} ${h === 1 ? "گھنٹہ" : "گھنٹے"}` : `${h}h`;
  const mins = l === "ur" ? `${mm} منٹ` : `${mm}m`;
  if (d > 0) return h ? `${days} ${hours}` : days;
  if (h > 0) return mm ? `${hours} ${mins}` : hours;
  return mins;
}
