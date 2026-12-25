// The sheets of a Streak campaign (boards 18, 19, 26; UI/UX H.4 to H.6): Extend
// deadline, the 12-hour decision, Adjust Units, End Campaign and Find Another Donor.
// They only collect the seeker's choice. The screen sends it, and the server decides.
import React, { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import LifecycleButton from "./LifecycleButton";
import LifecycleDonorPicker from "./LifecycleDonorPicker";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import type { LcCampaign, LcCampaignUnit, LcSuggestedDonor } from "../api/requests";
import { errorKey, formatLeft } from "../utils/lifecycleCardModel";
import { presentCard, type LcCardState } from "../utils/lifecyclePresentation";
import { adjustBounds, campaignLook, extendPreview, lengthenedUnits, MIN_UNITS, removeEffect } from "../utils/lifecycleCampaignModel";
import { dayMonth, lang, pktKey, pktLabel } from "../utils/lifecycleTime";

export type CampaignSheet = null | "extend" | "decide" | "adjust" | "end" | { find: string };

type Props = {
  sheet: CampaignSheet;
  c: LcCampaign;
  now: number;
  /** The action being sent, if any. */
  busy: string | null;
  /** Why the last action was refused, shown in the sheet. */
  error: string | null;
  onSheet: (s: CampaignSheet) => void;
  onAct: (action: string, body?: Record<string, unknown>) => void;
  onFind: (unit: LcCampaignUnit, donorId: string) => void;
};

function useText() {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [name, v]) => s.split(`{${name}}`).join(String(v)), t(k as TranslationKey));
  return { d, tr, l: lang(language), isRTL, row: isRTL ? ("row-reverse" as const) : ("row" as const), align: isRTL ? ("right" as const) : ("left" as const) };
}

export default function LifecycleCampaignSheets(p: Props) {
  const { d, align } = useText();
  const { sheet, c, onSheet, error } = p;
  const close = () => onSheet(null);
  const unit = sheet && typeof sheet === "object" ? c.units.find((u) => u.id === sheet.find) : null;
  return (
    <Modal visible={!!sheet} transparent animationType="slide" onRequestClose={close}>
      <Pressable testID="lc-campaign-scrim" style={{ flex: 1, minHeight: 60, backgroundColor: d.scrim }} onPress={close} />
      <View style={{ backgroundColor: d.canvasAlt, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "88%" }}>
        <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: d.dot, marginTop: 10 }} />
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 30, gap: 12 }}>
          {error ? (
            <View testID="lc-campaign-error" accessibilityRole="alert" style={{ backgroundColor: "#2B1B1E", borderRadius: 14, padding: 12 }}>
              <AppText variant="bodySmall" style={{ color: "#FFFFFF", textAlign: align }}>{error}</AppText>
            </View>
          ) : null}
          {sheet === "extend" ? <Extend {...p} /> : null}
          {sheet === "decide" ? <Decide {...p} /> : null}
          {sheet === "adjust" ? <Adjust {...p} /> : null}
          {sheet === "end" ? <End {...p} /> : null}
          {unit ? <Find {...p} unit={unit} /> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

function Title({ children }: { children: string }) {
  const { d, align } = useText();
  return <AppText variant="h3" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{children}</AppText>;
}

function Box({ tone = "plain", children }: { tone?: "plain" | "warn"; children: React.ReactNode }) {
  const { d } = useText();
  return <View style={{ backgroundColor: tone === "warn" ? d.warnBg : d.surface, borderWidth: 1, borderColor: tone === "warn" ? d.warnBorder : d.border, borderRadius: 14, padding: 12, gap: 6 }}>{children}</View>;
}

function Line({ children, muted, bold, warn, testID }: { children: string; muted?: boolean; bold?: boolean; warn?: boolean; testID?: string }) {
  const { d, align } = useText();
  return <AppText testID={testID} variant={muted ? "caption" : "bodySmall"} weight={bold ? "bold" : "regular"} style={{ color: warn ? d.warnText : muted ? d.muted : d.ink, textAlign: align }}>{children}</AppText>;
}

function Option({ label, on, onPress, busy, testID, wide }: { label: string; on?: boolean; onPress: () => void; busy?: boolean; testID: string; wide?: boolean }) {
  return <LifecycleButton testID={testID} label={label} kind={on ? "primary" : "outline"} busy={busy} onPress={onPress} style={wide ? undefined : { flex: 1 }} />;
}

// H.5.1 early extension: +1/+2/+3 days from the later of the deadline and now, or Unlimited
function Extend({ c, now, busy, onAct }: Props) {
  const { tr, l, row } = useText();
  const [days, setDays] = useState<number | "unlimited">(1);
  const p = typeof days === "number" ? extendPreview(c.cd, now, days) : null;
  const when = p ? pktLabel(new Date(p.atMs).toISOString(), l) : "";
  const grow = lengthenedUnits(c.units);
  return (
    <>
      <Title>{tr("lc2Extend")}</Title>
      <View style={{ flexDirection: row, gap: 6 }}>
        {[1, 2, 3].map((n) => <Option key={n} testID={`lc-extend-${n}`} label={tr(n === 1 ? "lc2ExtendOneDay" : "lc2ExtendDays", { n })} on={days === n} onPress={() => setDays(n)} />)}
      </View>
      {c.allowed.makeUnlimited ? <Option wide testID="lc-extend-unlimited" label={tr("lc2MakeUnlimited")} on={days === "unlimited"} onPress={() => setDays("unlimited")} /> : null}
      <Box>
        {p ? (
          <>
            <Line muted>{tr("lc2NewDeadline")}</Line>
            <Line bold testID="lc-extend-preview">{`${when} PKT`}</Line>
            <Line muted>{tr(p.fromDeadline ? "lc2CountedFromDeadline" : "lc2CountedFromNow")}</Line>
          </>
        ) : (
          <Line>{tr("lc2MakeUnlimitedHint")}</Line>
        )}
      </Box>
      {grow.length ? (
        <Box tone="warn">
          <Line warn testID="lc-extend-grow">
            {tr(grow.length === 1 ? "lc2WindowsGrow" : "lc2WindowsGrowMany", { n: grow.length, units: grow.map((n) => tr("lc2UnitN", { n })).join(", ") })}
          </Line>
        </Box>
      ) : null}
      <LifecycleButton
        testID="lc-extend-send"
        kind="primary"
        label={p ? tr("lc2ExtendTo", { when: dayMonth(pktKey(p.atMs - 1), l) }) : tr("lc2SwitchUnlimited")}
        busy={busy === "extend" || busy === "make_unlimited"}
        onPress={() => (p ? onAct("extend", { days }) : onAct("make_unlimited"))}
      />
    </>
  );
}

// H.5.3 the deadline was reached: the seeker decides within 12 hours
function Decide({ c, now, busy, onAct, onSheet }: Props) {
  const { d, tr, l, row, align, isRTL } = useText();
  const look = campaignLook(c.status);
  return (
    <>
      <View style={{ alignSelf: isRTL ? "flex-end" : "flex-start", backgroundColor: look.tint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
        <AppText variant="caption" weight="bold" style={{ color: look.text }}>{tr("lc2CampaignAwaiting")}</AppText>
      </View>
      <Title>{tr("lc2DecisionTitle")}</Title>
      {c.decisionDueAt ? (
        <AppText variant="bodySmall" weight="bold" style={{ color: d.red, textAlign: align }}>
          {tr("lc2DecideBy", { when: pktLabel(c.decisionDueAt, l), left: formatLeft(Date.parse(c.decisionDueAt) - now, l) })}
        </AppText>
      ) : null}
      <Box><Line>{tr("lc2DecisionState", { k: c.counts.completed, n: c.unitsTotal })}</Line></Box>
      <View style={{ flexDirection: row, gap: 6 }}>
        {[1, 2, 3].map((n) => <Option key={n} testID={`lc-decision-extend-${n}`} label={tr(n === 1 ? "lc2ExtendOneDay" : "lc2ExtendDays", { n })} busy={busy === `extend:${n}`} onPress={() => onAct("extend", { days: n })} />)}
      </View>
      <Option wide testID="lc-decision-unlimited" label={tr("lc2MakeUnlimited")} busy={busy === "make_unlimited"} onPress={() => onAct("make_unlimited")} />
      <Option wide testID="lc-decision-adjust" label={tr("lc2AdjustUnits")} onPress={() => onSheet("adjust")} />
      <LifecycleButton testID="lc-decision-end" kind="ending" label={tr("lc2EndCampaign")} onPress={() => onSheet("end")} />
      <Line muted>{tr("lc2DecisionNoAnswer")}</Line>
    </>
  );
}

// H.6 Adjust Units: a stepper; taking Units away means choosing which, then confirming
function Adjust({ c, busy, onAct, onSheet }: Props) {
  const { d, tr, row, align, isRTL } = useText();
  const [step, setStep] = useState<"count" | "pick" | "confirm">("count");
  const [add, setAdd] = useState(0);
  const [remove, setRemove] = useState<string[]>([]);
  const total = c.unitsTotal + add;
  const bounds = adjustBounds(total, c.allowed);
  const unitName = (u: LcCampaignUnit) => tr("lc2UnitN", { n: u.number });
  const chosen = c.units.filter((u) => remove.includes(u.id));
  const sending = busy === "adjust_units";

  if (step === "confirm")
    return (
      <>
        <Title>{tr("lc2RemoveConfirmTitle", { units: chosen.map(unitName).join(", ") })}</Title>
        <Line>{tr("lc2RemoveLeaves", { n: c.unitsTotal - chosen.length })}</Line>
        <Box>
          {chosen.map((u) => {
            const effect = removeEffect(u);
            return <Line key={u.id}>{`• ${tr(effect === "open" ? "lc2RemoveOpenLine" : effect === "accepted" ? "lc2RemoveAcceptedLine" : "lc2RemovePendingLine", { unit: unitName(u), name: u.current?.donor.name || tr("lc2Donor") })}`}</Line>;
          })}
        </Box>
        <Line muted>{tr("lc2RemovedUnitsKeep")}</Line>
        <Line muted>{tr("lc2NotFindAnother")}</Line>
        <LifecycleButton testID="lc-adjust-remove-send" kind="ending" label={tr(chosen.length === 1 ? "lc2RemoveOne" : "lc2RemoveN", { n: chosen.length })} busy={sending} onPress={() => onAct("adjust_units", { remove })} />
        <LifecycleButton label={tr("lc2BackLabel")} onPress={() => setStep("pick")} />
      </>
    );

  if (step === "pick")
    return (
      <>
        <Title>{tr("lc2RemoveUnits")}</Title>
        <Line muted>{tr("lc2ChooseRemove")}</Line>
        {c.units.map((u) => {
          const effect = removeEffect(u);
          const locked = effect === "completed" || effect === "committed";
          const on = remove.includes(u.id);
          const off = locked || (!on && c.unitsTotal - remove.length <= MIN_UNITS);
          const look = presentCard((u.current ?? { stage: null }) as LcCardState);
          return (
            <Pressable
              key={u.id}
              testID={`lc-adjust-remove-${u.number}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: off }}
              disabled={off}
              onPress={() => setRemove((xs) => (on ? xs.filter((x) => x !== u.id) : [...xs, u.id]))}
              style={{ flexDirection: row, gap: 10, borderWidth: 1, borderColor: on ? d.teal : d.border, backgroundColor: locked ? d.segment : d.surface, borderRadius: 12, padding: 10, minHeight: 44, opacity: off && !locked ? 0.5 : 1 }}
            >
              <Icon name={locked ? "lock-closed-outline" : on ? "checkbox" : "square-outline"} size={20} color={on ? d.teal : d.muted} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: row, gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <AppText variant="bodySmall" weight="bold" style={{ color: d.ink }}>{unitName(u)}</AppText>
                  <View style={{ backgroundColor: effect === "completed" ? "#D3F4DE" : u.current ? look.tint : d.segment, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <AppText variant="caption" weight="bold" style={{ color: effect === "completed" ? "#14532D" : u.current ? look.text : d.text2 }}>
                      {effect === "completed" ? tr("lc2TileCompleted") : u.current ? tr(look.nameKey) : tr("lc2CountOpen")}
                    </AppText>
                  </View>
                </View>
                {u.current ? <Line muted>{u.current.donor.name || tr("lc2Donor")}</Line> : null}
                {effect === "completed" ? <Line muted>{tr("lc2RemoveCompleted")}</Line> : null}
                {effect === "committed" ? <Line muted>{tr("lc2RemoveCommitted")}</Line> : null}
                {effect === "open" ? <Line muted>{tr("lc2RemoveNoDonor")}</Line> : null}
                {effect === "accepted" || effect === "pending" ? (
                  <AppText variant="caption" style={{ color: "#8A2C06", textAlign: align }}>{tr(effect === "accepted" ? "lc2RemoveAccepted" : "lc2RemovePending")}</AppText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
        <Line muted>{tr("lc2RemoveRule")}</Line>
        <LifecycleButton testID="lc-adjust-remove-next" kind="ending" disabled={!remove.length} label={tr(remove.length === 1 ? "lc2RemoveOne" : "lc2RemoveN", { n: remove.length })} onPress={() => setStep("confirm")} />
        <LifecycleButton label={tr("lc2BackLabel")} onPress={() => { setRemove([]); setStep("count"); }} />
      </>
    );

  const minus = add > 0 || c.allowed.decrease;
  return (
    <>
      <Title>{tr("lc2AdjustUnits")}</Title>
      <Line muted>{tr("lc2AdjustRange")}</Line>
      <View style={{ flexDirection: row, alignItems: "center", gap: 10, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 14, padding: 12 }}>
        <View style={{ flex: 1 }}>
          <AppText testID="lc-adjust-total" variant="h3" weight="bold" style={{ color: d.ink, textAlign: align }}>{tr("lc2UnitsCount", { n: total })}</AppText>
          {add ? <Line muted>{tr("lc2AdjustAdding", { n: c.unitsTotal, k: add })}</Line> : null}
        </View>
        <LifecycleButton testID="lc-adjust-minus" label="−" disabled={!minus} onPress={() => (add ? setAdd((n) => n - 1) : setStep("pick"))} style={{ width: 48 }} />
        <LifecycleButton testID="lc-adjust-add" label="+" kind="primary" disabled={!bounds.canAdd} onPress={() => setAdd((n) => n + 1)} style={{ width: 48 }} />
      </View>
      {c.allowed.increaseReason === "ADJUST_NEEDS_12H" ? (
        <>
          <Box tone="warn"><Line warn>{tr("lc2AddingOff")}</Line></Box>
          {c.allowed.extend ? <LifecycleButton label={tr("lc2Extend")} onPress={() => onSheet(c.status === "awaiting_decision" ? "decide" : "extend")} /> : null}
        </>
      ) : c.allowed.increaseReason ? (
        <Line muted>{tr(errorKey(c.allowed.increaseReason))}</Line>
      ) : null}
      {add ? <Line muted>{tr("lc2AdjustNewOpen")}</Line> : null}
      {add ? <LifecycleButton testID="lc-adjust-send" kind="primary" label={tr(add === 1 ? "lc2AddOneUnit" : "lc2AddUnits", { n: add })} busy={sending} onPress={() => onAct("adjust_units", { add })} /> : null}
      {c.allowed.decrease && !add ? <LifecycleButton testID="lc-adjust-pick" label={tr("lc2RemoveUnits")} onPress={() => setStep("pick")} /> : null}
    </>
  );
}

/** End Campaign, confirmed: every card that ends and every one that carries on. */
function End({ c, busy, onAct, onSheet }: Props) {
  const { tr } = useText();
  return (
    <>
      <Title>{tr("lc2EndTitle")}</Title>
      <Box>
        {c.units.map((u) => {
          const effect = removeEffect(u);
          if (effect === "completed") return null;
          const key = effect === "open" ? "lc2EndOpenUnit" : effect === "committed" ? "lc2EndCommittedLine" : "lc2EndOpenLine";
          return <Line key={u.id}>{`• ${tr(key, { unit: tr("lc2UnitN", { n: u.number }), name: u.current?.donor.name || tr("lc2Donor") })}`}</Line>;
        })}
      </Box>
      <Line muted>{tr("lc2EndCantUndo")}</Line>
      <LifecycleButton testID="lc-end-send" kind="ending" label={tr("lc2EndCampaign")} busy={busy === "end_campaign"} onPress={() => onAct("end_campaign")} />
      <LifecycleButton label={tr("lc2BackLabel")} onPress={() => onSheet(c.status === "awaiting_decision" ? "decide" : null)} />
    </>
  );
}

// H.4 Find Another Donor for an open Unit: one suggested donor
function Find({ c, unit, now, busy, onFind }: Props & { unit: LcCampaignUnit }) {
  const { tr, l } = useText();
  const [picked, setPicked] = useState<LcSuggestedDonor | null>(null);
  const left = unit.offerUntil ? Date.parse(unit.offerUntil) - now : 0;
  return (
    <>
      <Title>{tr("lc2UnitNeedsTitle", { n: unit.number })}</Title>
      <Line muted>{`${tr("lc2PickOne")}${left > 0 ? ` ${tr("lc2OfferOpenFor", { left: formatLeft(left, l) })}` : ""}`}</Line>
      <LifecycleDonorPicker mode="single" count={5} requestId={c.id} onChange={(_ids, donors) => setPicked(donors[0] ?? null)} />
      <LifecycleButton
        testID="lc-find-send"
        kind="primary"
        label={picked ? tr("lc2SendTo", { name: picked.fullName }) : tr("lc2Send")}
        disabled={!picked}
        busy={busy === "find"}
        onPress={() => { if (picked) onFind(unit, picked._id); }}
      />
      <Line muted>{tr("lc2SameUnitHint", { n: c.unitsTotal })}</Line>
      <Line muted>{tr("lc2NotSuggested")}</Line>
    </>
  );
}
