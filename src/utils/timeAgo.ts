// Short relative time ("just now", "12 min ago", "4 h ago", "3 d ago") built
// from translation templates so it follows the app language.
export function timeAgo(iso: string | number | Date, t: (k: any) => string): string {
  const then = new Date(iso).getTime();
  if (!then || Number.isNaN(then)) return "";
  const mins = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (mins < 1) return t("agoJustNow");
  if (mins < 60) return t("agoMin").replace("{n}", String(mins));
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t("agoHour").replace("{n}", String(hours));
  return t("agoDay").replace("{n}", String(Math.floor(hours / 24)));
}
