// What a conversation is about, in words: roles, type, status, the one countdown that
// matters now, and suggested messages. Everything comes from the conversation the server
// returned, never from the mode the app is in. Pure, so it is tested in Node.
import type { ChatRow, Conversation, RequestContext } from "../api/chats";
import type { ChatT } from "../i18n/chatTranslations";
import { countdown, leftText, nextLineText, type LcCardView } from "../utils/lifecycleCardModel";
import { presentCard } from "../utils/lifecyclePresentation";
import { dayMonth, formatLeft, pktClock, pktKey, shortDay, type Lang } from "../utils/lifecycleTime";
import { statusPill } from "../organizations/bloodRequests";
import { tripMeta, tripStatusKey } from "../organizations/ambulance";
import { careMeta, careStatusKey } from "../organizations/hospital";
import { ms, type LocalMessage } from "./model";

/** "4:36 PM", and "16:36" in Urdu, as the deadlines of a request are written. Pakistan time. */
export function chatClock(at: number, lang: Lang): string {
  const clock = pktClock(at);
  if (lang === "ur") return clock;
  const h = Number(clock.slice(0, 2));
  return `${h % 12 || 12}${clock.slice(2)} ${h < 12 ? "AM" : "PM"}`;
}
/** "27 Dec, 4:36 PM", with the year when it isn't this one. */
export function chatDateTime(iso: string | null | undefined, now: number, lang: Lang): string {
  const at = ms(iso);
  if (!at) return "";
  const day = pktKey(at);
  const year = day.slice(0, 4) === pktKey(now).slice(0, 4) ? "" : ` ${day.slice(0, 4)}`;
  return `${dayMonth(day, lang)}${year}${lang === "ur" ? "، " : ", "}${chatClock(at, lang)}`;
}

export type Tone = "ok" | "warn" | "neutral";
export type StatusView = { text: string; tone: Tone; icon: string };
const camel = (k: string) => k.replace(/(^|_)([a-z0-9])/g, (_, _u, c: string) => c.toUpperCase());

// The service status, as its own screens show it
export function serviceStatus(kind: string, status: string, t: ChatT, staff = false): StatusView {
  if (kind === "ambulance_trip") {
    const m = tripMeta(status as any);
    return { text: t(tripStatusKey(status)), tone: m.kind, icon: m.icon };
  }
  if (kind === "hospital_request") {
    const m = careMeta(status as any);
    return { text: t(careStatusKey(status)), tone: m.kind, icon: m.icon };
  }
  const m = statusPill(staff ? "staff" : "mine", status);
  return { text: t(m.labelKey), tone: m.kind, icon: m.icon };
}

type CardState = { stage: string | null; holdReasons: string[]; final: { status: string } | null };
export function requestStatus(card: CardState, t: ChatT): StatusView {
  const p = presentCard(card as any);
  if (p.held) return { text: t("chatOnHold"), tone: "warn", icon: p.icon };
  const good = ["accepted", "seeker_selected", "arrangement_confirmed", "donation_started", "completed"].includes(p.family);
  return { text: t(p.nameKey), tone: good ? "ok" : p.family === "needs_attention" ? "warn" : "neutral", icon: p.icon };
}

const typeText = (kind: string, method: string | null | undefined, t: ChatT) => (kind === "blood_request" ? t(`chatRequest_${method || "simple"}`) : t(`chatKind_${kind}`));

/** "Donor — Simple Request": who the other person is and what the chat is about. */
/** What a service conversation is about: the server writes a blood request as "O+ blood, 2 units". */
export function serviceTitle(kind: string, title: string, t: ChatT): string {
  if (kind === "ambulance_trip") return "";
  const held = kind === "bloodbank_request" ? /^(\S+) blood, (\d+) units?$/.exec(title) : null;
  return held ? t(held[2] === "1" ? "chatBloodUnit" : "chatBloodUnits", { group: `\u2066${held[1]}\u2069`, n: held[2] }) : title;
}
/** "#DCBC74", kept in that order inside Urdu text. */
export const refText = (reference: string): string => `\u2066#${reference}\u2069`;
export const rowLabel = (row: ChatRow, t: ChatT): string => `${t(`chatRole_${row.other.role}`)} · ${serviceTitle(row.kind, row.service?.title || "", t) || typeText(row.kind, row.request?.method, t)}`;
export const rowStatus = (row: ChatRow, t: ChatT): StatusView | null => (row.request ? requestStatus(row.request, t) : row.service?.status ? serviceStatus(row.kind, row.service.status, t, row.key[0] === "o") : null);

/** The card with the one action hint the shared "next step" sentence needs. */
function cardOf(ctx: RequestContext, now: number): LcCardView {
  const opens = ctx.card.appointment ? ms(ctx.card.appointment.chooseOpensAt) : 0;
  return { ...ctx.card, allowedActions: opens > now ? [{ action: "choose", enabled: false, reason: "CHOOSE_NOT_OPEN" }] : [] };
}

export type Fact = { label: string; value: string };
export type ContextView = {
  title: string;
  reference: string;
  status: StatusView;
  /** The one line about time; null when nothing is running. */
  timer: { text: string; urgent: boolean } | null;
  intro: string;
  next: string | null;
  facts: Fact[];
  ended: boolean;
  /** When the server's deadline passes: load the conversation again then. */
  refreshAt: number | null;
};

export function contextView(c: Conversation, now: number, t: ChatT, lang: Lang): ContextView {
  const their = t(`chatRole_${c.other.role}`);
  const { context: ctx } = c;
  if (ctx.type === "service") {
    const type = typeText(c.kind, null, t);
    const staff = c.key[0] === "o";
    const s = ctx.summary || {};
    const timer =
      ctx.open && c.kind === "bloodbank_request" && s.holdUntil
        ? { text: t("chatHeldUntil", { when: chatDateTime(s.holdUntil, now, lang) }), urgent: false }
        : ctx.open && c.kind === "hospital_request" && s.scheduledAt
          ? { text: t("convBookedFor", { when: chatDateTime(s.scheduledAt, now, lang) }), urgent: false }
          : ctx.open && c.kind === "ambulance_trip" && s.etaMinutes
            ? { text: t("convEta", { n: s.etaMinutes }), urgent: false }
            : null;
    return {
      title: `${their} · ${serviceTitle(c.kind, ctx.title, t) || type}`,
      reference: ctx.reference,
      status: serviceStatus(c.kind, ctx.status, t, staff),
      timer,
      intro: staff ? t("chatIntroStaff", { name: ctx.organization.name, type }) : t("chatIntroService", { name: ctx.organization.name, type }),
      next: null,
      facts: [
        { label: t("chatTheirRole"), value: their },
        { label: t("chatReference"), value: refText(ctx.reference) },
        { label: t("chatBranch"), value: [ctx.branch.name, ctx.branch.city].filter(Boolean).join(", ") },
        { label: t("chatEndedOn"), value: ctx.endedAt ? chatDateTime(ctx.endedAt, now, lang) : "" },
      ].filter((f) => f.value),
      ended: !ctx.open,
      refreshAt: null,
    };
  }

  const card = cardOf(ctx, now);
  const type = typeText(c.kind, card.method, t);
  const ended = !!card.final;
  const held = !ended && card.holdReasons.length > 0;
  const cd = ended || held ? null : countdown(card, now, lang);
  let timer: ContextView["timer"] = null;
  if (held && card.paused) timer = { text: t("chatPausedLeft", { time: formatLeft(card.paused.remainingMs, lang) }), urgent: false };
  // Never a countdown below zero: the server is about to say what happens next
  else if (cd?.overdue && card.deadline?.kind !== "d9") timer = { text: t("chatUpdating"), urgent: false };
  else if (cd && !cd.overdue) timer = { text: `${t(cd.whatKey)} ${cd.when} · ${leftText(cd, t)}`, urgent: cd.urgent };
  const dl = card.deadline ? ms(card.deadline.at) : 0;
  return {
    title: `${their} · ${type}`,
    reference: ctx.reference,
    status: requestStatus(card, t),
    timer,
    intro: t(`chatIntro${ended ? "Ended" : ""}_${c.me.role}`, { type }),
    next: nextLineText(card, t, lang),
    facts: [
      { label: t("chatYourRole"), value: t(`chatRole_${c.me.role}`) },
      { label: t("chatReference"), value: refText(ctx.reference) },
      { label: t("chatBloodGroup"), value: card.bloodGroup },
      { label: t("chatUnits"), value: ctx.unitsTotal > 1 && ctx.unitNumber ? t("chatUnitOf", { n: ctx.unitNumber, total: ctx.unitsTotal }) : t("chatUnitsTotal", { n: ctx.unitsTotal }) },
      { label: t("chatAppointmentDate"), value: card.appointment ? shortDay(card.appointment.date, lang) : "" },
      { label: t("chatCampaignDeadline"), value: ctx.campaign ? (ctx.campaign.unlimited || !ctx.campaign.deadline ? t("chatNoDeadline") : chatDateTime(ctx.campaign.deadline, now, lang)) : "" },
      { label: t("chatCreated"), value: chatDateTime(card.createdAt, now, lang) },
      { label: t("chatAccepted"), value: chatDateTime(card.acceptedAt, now, lang) },
      { label: t("chatEndedOn"), value: card.final?.at ? chatDateTime(card.final.at, now, lang) : "" },
    ].filter((f) => f.value),
    ended,
    refreshAt: !ended && !held && dl > now ? dl : null,
  };
}

/** The name of a step shown between the messages. */
export function stepText(c: Conversation, status: string, t: ChatT): string {
  if (c.context.type === "service") return serviceStatus(c.kind, status, t, c.key[0] === "o").text;
  const special: Record<string, string> = {
    accepted: "lc2StageAccepted",
    selection_cancelled: "chatStep_selection_cancelled",
    start_extended: "chatStep_start_extended",
    date_changed: "chatStep_date_changed",
  };
  if (special[status]) return t(special[status]);
  const stage = ["seeker_selected", "arrangement_confirmed", "donation_started", "needs_attention"].includes(status);
  return t(`lc2${stage ? "Stage" : "Final"}${camel(status)}`);
}

/** The screen that belongs to this conversation. */
export function requestRoute(c: Conversation): { pathname: string; params: Record<string, string> } | null {
  return c.context.type === "request" ? { pathname: "/lifecycle/card/[cardId]", params: { cardId: c.context.card.id } } : null;
}

// ---- suggested messages -------------------------------------------------------------------

const REQUEST: Record<string, { seeker: string[]; donor: string[] }> = {
  accepted: { seeker: ["sgThanksWhen", "sgStillAvailable", "sgUrgent"], donor: ["sgStillNeeded", "sgWhichHospital", "sgComeWhen"] },
  seeker_selected: { seeker: ["sgConfirming", "sgReachWhen"], donor: ["sgPleaseConfirm", "sgWhichHospital", "sgComeWhen"] },
  arrangement_confirmed: { seeker: ["sgLeftYet", "sgCallArrive", "sgAtHospital"], donor: ["sgOnWay", "sgArrived", "sgLate", "sgWhereGo"] },
  donation_started: { seeker: ["sgThankDonating", "sgTellDone"], donor: ["sgDonationDone", "sgWhereGo"] },
  needs_attention: { seeker: ["sgWhatHappened"], donor: ["sgWhatHappened", "sgDonationDone"] },
};
// Before the day of an appointment nobody is on the way yet
const APPOINTMENT_AHEAD: Record<string, string[]> = { accepted: ["sgDateFine"], seeker_selected: ["sgDateFine"], arrangement_confirmed: ["sgSeeYouDate", "sgDateFine"] };
const SERVICE: Record<string, Record<string, { user: string[]; org: string[] }>> = {
  bloodbank_request: {
    sent: { user: ["sgBbAvailable", "sgBbWhen", "sgBringWhat"], org: ["sgBbForm"] },
    checking: { user: ["sgBbAvailable", "sgBbWhen", "sgBringWhat"], org: ["sgBbForm"] },
    needs_info: { user: ["sgBbWhen"], org: ["sgBbForm"] },
    held: { user: ["sgBbWhenReady", "sgBringWhat"], org: ["sgBbForm"] },
    ready: { user: ["sgBbComing", "sgBringWhat"], org: ["sgBbReady", "sgBbForm"] },
  },
  ambulance_trip: { "*": { user: ["sgAmbWhere", "sgAmbReady", "sgAmbUrgent"], org: ["sgAmbComing", "sgAmbPhone", "sgAmbGate"] } },
  hospital_request: { "*": { user: ["sgBringWhat", "sgHosDept", "sgHosTime"], org: ["sgHosReports", "sgHosEarly"] } },
};

/** Texts to offer now. Empty when nothing can be sent; one I already sent isn't offered again. */
export function suggestionsFor(c: Conversation, messages: LocalMessage[], now: number, t: ChatT, lang: Lang): string[] {
  if (!c.access.write) return [];
  let keys: string[] = [];
  let date = "";
  if (c.context.type === "request") {
    const { card } = c.context;
    const stage = card.stage || "";
    keys = REQUEST[stage]?.[c.me.role as "seeker" | "donor"] ?? [];
    if (card.appointment && card.appointment.date > pktKey(now)) {
      date = shortDay(card.appointment.date, lang);
      keys = APPOINTMENT_AHEAD[stage] ? [...APPOINTMENT_AHEAD[stage], ...keys.filter((k) => ["sgWhichHospital", "sgStillAvailable", "sgWhereGo", "sgConfirming"].includes(k))] : keys;
    }
  } else if (c.context.open) {
    const of = SERVICE[c.kind];
    keys = (of?.[c.context.status] ?? of?.["*"])?.[c.key[0] === "o" ? "org" : "user"] ?? [];
  }
  const sent = new Set(messages.filter((m) => m.from === "me").map((m) => m.text));
  return keys.map((k) => t(k, { date })).filter((text) => !sent.has(text));
}
