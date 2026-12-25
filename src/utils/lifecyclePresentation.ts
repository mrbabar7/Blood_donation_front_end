// Presentation of a request card's state.
// Presentation only: the server decides every state and action (D-22); this file
// maps the server's keys to the board 01 / UI-UX section C name, colours and icon.
// The vocabulary comes from src/constants/requestLifecycleStatuses.json, an exact
// copy of the backend's services/requestLifecycle/statuses.json (hash-checked in
// tests/lifecyclePresentation.test.mjs). Anything unknown gets a neutral look.
import fixture from "../constants/requestLifecycleStatuses.json";
import type { TranslationKey } from "../i18n/translations";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";

export const STATUS_FIXTURE_SHA256 = "8ad154347eee2931032f584e200837ff487568e911123967181e9818930521d2";

export type LcStage = "pending" | "accepted" | "seeker_selected" | "arrangement_confirmed" | "donation_started" | "needs_attention";
export type LcHoldReason = "donor_busy" | "unit_being_arranged";
export type LcFamily = keyof typeof fixture.families;

export type LcCardState = {
  stage: LcStage | null;
  holdReasons?: LcHoldReason[];
  final?: { status: string | null } | null;
};

export type LcPresentation = {
  key: string;
  nameKey: TranslationKey;
  family: LcFamily;
  text: string;
  tint: string;
  icon: MaterialSymbolName;
  cardStyle: string;
  /** 1..5 for the five-segment stage bar; null on final cards (no progress bar). */
  stageIndex: number | null;
  isFinal: boolean;
  held: boolean;
};

// Board 01 icons mapped onto the app's symbol set.
const FAMILY_ICON: Record<LcFamily, MaterialSymbolName> = {
  pending: "hourglass",
  accepted: "checkCircle",
  seeker_selected: "person",
  arrangement_confirmed: "eventAvailable",
  donation_started: "bloodtype",
  needs_attention: "warning",
  on_hold: "timer",
  completed: "verified",
  other_final: "cancel",
};

const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase());
export const stageNameKey = (k: string) => `lc2Stage${camel(k)}` as TranslationKey;
export const finalNameKey = (k: string) => `lc2Final${camel(k)}` as TranslationKey;
export const holdNameKey = (k: string) => `lc2Hold${camel(k)}` as TranslationKey;

const STAGES = new Map(fixture.stages.map((s) => [s.key, s]));
const FINALS = new Map(fixture.finals.map((f) => [f.key, f]));

const look = (family: LcFamily) => {
  const f = fixture.families[family];
  return { family, text: f.text, tint: f.tint, icon: FAMILY_ICON[family], cardStyle: f.card };
};

export const UNKNOWN_PRESENTATION: LcPresentation = {
  key: "unknown",
  nameKey: "lc2StatusUnknown" as TranslationKey,
  ...look("other_final"),
  stageIndex: null,
  isFinal: false,
  held: false,
};

/** A request made before the Request Lifecycle whose old result has no match in the vocabulary. */
const EARLIER_CLOSED = "earlier_closed";

/** The status chip of a card: final status, else the On Hold overlay, else its stage. */
export function presentCard(card: LcCardState): LcPresentation {
  const finalKey = card.final?.status ?? null;
  if (finalKey) {
    const f = FINALS.get(finalKey);
    if (finalKey === EARLIER_CLOSED) return { ...UNKNOWN_PRESENTATION, key: finalKey, nameKey: finalNameKey(finalKey), isFinal: true };
    if (!f) return UNKNOWN_PRESENTATION;
    return { key: f.key, nameKey: finalNameKey(f.key), ...look(f.family as LcFamily), stageIndex: null, isFinal: true, held: false };
  }
  const s = card.stage ? STAGES.get(card.stage) : undefined;
  if (!s) return UNKNOWN_PRESENTATION;
  const held = (card.holdReasons?.length ?? 0) > 0;
  return {
    key: s.key,
    nameKey: stageNameKey(s.key),
    ...look(held ? "on_hold" : (s.family as LcFamily)),
    stageIndex: s.stageIndex,
    isFinal: false,
    held,
  };
}

export const ALL_STAGE_KEYS = fixture.stages.map((s) => s.key);
export const ALL_FINAL_KEYS = fixture.finals.map((f) => f.key);
export const ALL_HOLD_KEYS = fixture.holdReasons.map((h) => h.key);
