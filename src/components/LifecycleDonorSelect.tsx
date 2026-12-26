// Choosing donors (C2 p.20; boards 07, 18, H.4): the server's donors who can take this
// request now. Three uses of one list:
//   units      a Streak or a multi-unit Appointment: one donor per Unit, with a place for
//              every Unit, Select all, change and remove
//   candidates several donors asked for the same Unit
//   one        a single donor for one Unit (Find Another Donor)
// The screen keeps the chosen donors; src/utils/donorSelection.ts holds the rules.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import FadeUp from "./FadeUp";
import Icon from "./Icon";
import InitialsAvatar from "./InitialsAvatar";
import LifecycleButton from "./LifecycleButton";
import Skeleton from "./Skeleton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { requestsV2Api, type LcSuggestedDonor } from "../api/requests";
import { selectAll, selectionCap, selectionStatus, tapDonor, type PickedDonor } from "../utils/donorSelection";
import { lifecycleLine } from "../utils/lifecycleListModel";

const PAGE = 20; // the server's largest page, and the most Units a Streak can have
const STEP = 6;

type Props = {
  mode: "units" | "candidates" | "one";
  /** Mode units: how many Units the request has. */
  units?: number;
  /** A request that exists, or the blood group and saved address of a new one. */
  requestId?: string;
  bloodGroup?: string;
  addressId?: string;
  value: PickedDonor[];
  onChange: (list: PickedDonor[]) => void;
  /** Donors the seeker can still contact this hour; null until known. */
  limitLeft: number | null;
  /** Changes when the list must be read again, e.g. after a send. */
  reloadKey?: number;
};

export default function LifecycleDonorSelect({ mode, units = 1, requestId, bloodGroup, addressId, value, onChange, limitLeft, reloadKey = 0 }: Props) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [name, v]) => s.split(`{${name}}`).join(String(v)), t(k as TranslationKey));
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const [donors, setDonors] = useState<LcSuggestedDonor[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [nextSkip, setNextSkip] = useState<number | null>(null);
  const [shown, setShown] = useState(STEP);
  const [state, setState] = useState<"loading" | "more" | "ready" | "error">("loading");
  /** The chosen donor whose place the next tap takes. */
  const [replacing, setReplacing] = useState<string | null>(null);
  const [fullNote, setFullNote] = useState(false);
  const run = useRef(0);

  const load = useCallback(
    async (skip: number) => {
      const mine = ++run.current;
      setState(skip ? "more" : "loading");
      try {
        const { data } = await requestsV2Api.suggestions({ requestId, bloodGroup, addressId, count: PAGE, skip });
        if (mine !== run.current) return;
        setDonors((cur) => (skip ? [...cur, ...data.donors.filter((x) => !cur.some((y) => y._id === x._id))] : data.donors));
        setTotal(data.total);
        setNextSkip(data.nextSkip);
        setState("ready");
      } catch {
        if (mine === run.current) setState("error");
      }
    },
    [requestId, bloodGroup, addressId],
  );
  useEffect(() => {
    setShown(STEP);
    load(0);
    return () => {
      run.current += 1;
    };
  }, [load, reloadKey]);

  const cap = mode === "one" ? 1 : selectionCap(mode === "units" ? units : null, limitLeft);
  const isChosen = (id: string) => value.some((x) => x.id === id);
  const inList = value.filter((x) => donors.some((y) => y._id === x.id)).length;
  const known = total == null ? null : Math.max(0, (nextSkip == null ? donors.length : total) - inList);
  const status = selectionStatus({ chosen: value.length, units, known, limitLeft });
  const target = value.find((x) => x.id === replacing) ?? null;

  const change = (list: PickedDonor[]) => {
    setFullNote(false);
    setReplacing(null);
    onChange(list);
  };
  const tap = (x: LcSuggestedDonor) => {
    const donor = { id: x._id, name: x.fullName };
    if (mode === "one") return change(isChosen(x._id) ? [] : [donor]);
    const r = tapDonor(value, donor, cap, target?.id ?? null);
    if (r.full) return setFullNote(true);
    change(r.list);
  };
  const more = () => {
    setShown((n) => n + STEP);
    if (shown + STEP > donors.length && nextSkip != null) load(nextSkip);
  };

  // A long appointment can have more Units than one page of donors: read on until every
  // Unit has one or there are no more donors.
  const [filling, setFilling] = useState(false);
  const chooseAll = async () => {
    const mine = run.current;
    let pool = donors;
    let skip = nextSkip;
    setFilling(true);
    try {
      while (skip != null && pool.filter((x) => !isChosen(x._id)).length < cap - value.length) {
        const { data } = await requestsV2Api.suggestions({ requestId, bloodGroup, addressId, count: PAGE, skip });
        if (mine !== run.current) return;
        pool = [...pool, ...data.donors.filter((x) => !pool.some((y) => y._id === x._id))];
        skip = data.nextSkip;
      }
    } catch {
      // Choose from the donors already read
    } finally {
      setFilling(false);
    }
    setDonors(pool);
    setNextSkip(skip);
    change(selectAll(value, pool.map((x) => ({ id: x._id, name: x.fullName })), cap));
  };

  const line = (text: string, id?: string) => <AppText testID={id} variant="caption" style={{ color: d.muted, textAlign: align }}>{text}</AppText>;

  return (
    <View testID="lc-donor-select" style={{ gap: 12 }}>
      {mode === "units" ? (
        <View testID="lc-unit-slots" style={{ gap: 10, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 18, padding: 14 }}>
          <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <AppText testID="lc-selected-count" accessibilityLiveRegion="polite" variant="body" weight="bold" style={{ color: d.ink, textAlign: align, flex: 1 }}>
              {tr("selCount", { n: value.length, units })}
            </AppText>
            {status.full && value.length ? (
              <LifecycleButton testID="lc-clear-all" label={t("selClear")} onPress={() => change([])} />
            ) : (
              <LifecycleButton testID="lc-select-all" label={t("selAll")} busy={filling} disabled={state === "loading" || !known} onPress={chooseAll} />
            )}
          </View>
          <View accessible accessibilityRole="progressbar" accessibilityLabel={tr("selCount", { n: value.length, units })} accessibilityValue={{ min: 0, max: units, now: value.length }} style={{ flexDirection: row, height: 8, borderRadius: 4, backgroundColor: d.track, overflow: "hidden" }}>
            <View style={{ width: `${status.percent}%`, backgroundColor: d.teal, borderRadius: 4 }} />
          </View>
          {/* One place per Unit: a chosen donor can be changed or removed */}
          <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            {Array.from({ length: units }, (_, i) => {
              const x = value[i];
              const on = !!x && x.id === replacing;
              return x ? (
                <Pressable
                  key={i}
                  testID={`lc-slot-${i + 1}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={tr("selSlotDonor", { n: i + 1, name: x.name })}
                  onPress={() => { setFullNote(false); setReplacing(on ? null : x.id); }}
                  style={{ flexDirection: row, alignItems: "center", gap: 6, minHeight: 44, maxWidth: "100%", borderRadius: 999, borderWidth: on ? 2 : 1, borderColor: d.teal, backgroundColor: d.tealTint, paddingHorizontal: 10 }}
                >
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: d.teal, alignItems: "center", justifyContent: "center" }}>
                    <AppText variant="caption" weight="bold" maxFontSizeMultiplier={1} style={{ color: d.onTeal }}>{String(i + 1)}</AppText>
                  </View>
                  <AppText variant="label" weight="semibold" numberOfLines={1} style={{ color: d.ink, flexShrink: 1 }}>{x.name.split(" ")[0] || t("lc2Donor")}</AppText>
                  <Icon symbol="swapHoriz" size={16} color={d.teal} />
                </Pressable>
              ) : (
                <View key={i} accessible accessibilityLabel={tr("selSlotOpen", { n: i + 1 })} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderStyle: "dashed", borderColor: d.dot, alignItems: "center", justifyContent: "center" }}>
                  <AppText variant="label" weight="semibold" style={{ color: d.muted }}>{String(i + 1)}</AppText>
                </View>
              );
            })}
          </View>
          {target ? (
            <View testID="lc-replace-bar" accessibilityLiveRegion="polite" style={{ gap: 8, backgroundColor: d.infoBg, borderWidth: 1, borderColor: d.infoBorder, borderRadius: 14, padding: 12 }}>
              <AppText variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>{tr("selReplaceHint", { name: target.name, n: value.indexOf(target) + 1 })}</AppText>
              <View style={{ flexDirection: row, gap: 8 }}>
                <LifecycleButton testID="lc-replace-remove" kind="ending" label={t("lc2RemoveDonor")} onPress={() => change(value.filter((x) => x.id !== target.id))} style={{ flex: 1 }} />
                <LifecycleButton testID="lc-replace-cancel" label={t("selKeep")} onPress={() => setReplacing(null)} style={{ flex: 1 }} />
              </View>
            </View>
          ) : fullNote ? (
            <AppText testID="lc-full-note" accessibilityRole="alert" variant="bodySmall" weight="semibold" style={{ color: d.warnText, textAlign: align }}>{status.open ? tr("selLimit", { n: cap }) : t("selFull")}</AppText>
          ) : status.note ? (
            <AppText testID={`lc-note-${status.note.key}`} variant="bodySmall" style={{ color: status.open ? d.warnText : d.okText, textAlign: align }}>{tr(status.note.key, status.note.vars)}</AppText>
          ) : (
            line(status.open === 1 ? t("selOpenOne") : tr("selOpen", { n: status.open }), "lc-open-units")
          )}
        </View>
      ) : mode === "candidates" && value.length ? (
        <View testID="lc-chosen" accessibilityLiveRegion="polite" style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
          {value.map((x) => (
            <Pressable
              key={x.id}
              testID={`lc-chosen-${x.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${t("lc2RemoveDonor")} ${x.name}`}
              onPress={() => change(value.filter((y) => y.id !== x.id))}
              style={{ flexDirection: row, alignItems: "center", gap: 6, minHeight: 44, maxWidth: "100%", borderRadius: 999, borderWidth: 1, borderColor: d.teal, backgroundColor: d.tealTint, paddingHorizontal: 12 }}
            >
              <AppText variant="label" weight="semibold" numberOfLines={1} style={{ color: d.ink, flexShrink: 1 }}>{x.name || t("lc2Donor")}</AppText>
              <Icon symbol="close" size={16} color={d.teal} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {mode === "candidates" && fullNote ? (
        <AppText testID="lc-full-note" accessibilityRole="alert" variant="bodySmall" weight="semibold" style={{ color: d.warnText, textAlign: align }}>{tr("selLimit", { n: cap })}</AppText>
      ) : null}

      {state === "loading" ? (
        <View testID="lc-donors-loading" accessible accessibilityLabel={t("searchingDonors")} style={{ gap: 10 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flexDirection: row, alignItems: "center", gap: 12, borderWidth: 1, borderColor: d.border, borderRadius: 16, backgroundColor: d.surface, padding: 12 }}>
              <Skeleton width={42} height={42} radius={21} />
              <View style={{ flex: 1, gap: 8 }}>
                <Skeleton width="60%" height={14} />
                <Skeleton width="85%" height={11} />
              </View>
            </View>
          ))}
        </View>
      ) : state === "error" && !donors.length ? (
        <View testID="lc-donors-error" style={{ gap: 10, alignItems: "center", paddingVertical: 12 }}>
          <AppText variant="bodySmall" style={{ color: d.text2, textAlign: "center" }}>{t("lc2SuggestFailed")}</AppText>
          <LifecycleButton testID="lc-donors-retry" label={t("retryLabel")} onPress={() => load(0)} style={{ paddingHorizontal: 24 }} />
        </View>
      ) : !donors.length ? (
        <View testID="lc-donors-empty" style={{ gap: 8, alignItems: "center", paddingVertical: 12 }}>
          <Icon symbol="search" size={26} color={d.muted} />
          <AppText variant="bodySmall" style={{ color: d.text2, textAlign: "center" }}>{t("lc2SuggestNone")}</AppText>
        </View>
      ) : (
        <View accessibilityRole={mode === "one" ? "radiogroup" : undefined} style={{ gap: 10 }}>
          {donors.slice(0, shown).map((x, i) => (
            <FadeUp key={x._id} delay={(i % STEP) * 40}>
              <DonorOption donor={x} chosen={isChosen(x._id)} unit={mode === "units" ? value.findIndex((y) => y.id === x._id) + 1 : 0} radio={mode === "one"} onPress={() => tap(x)} />
            </FadeUp>
          ))}
          {state === "error" ? line(t("lc2SuggestFailed")) : null}
          {shown < donors.length || nextSkip != null ? <LifecycleButton testID="lc-show-more" label={t("lc2ShowMore")} busy={state === "more"} onPress={more} /> : null}
        </View>
      )}
    </View>
  );
}

const DonorOption = React.memo(function DonorOption({ donor, chosen, unit, radio, onPress }: { donor: LcSuggestedDonor; chosen: boolean; unit: number; radio: boolean; onPress: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const far = donor.distance?.km ?? donor.distance?.band?.replace(/ km$/, "");
  const sub = [
    `\u200E${donor.bloodType}\u200E`,
    donor.district,
    far != null ? t("distanceAwayTemplate").replace("{d}", `\u200E${far}\u200E`) : "",
  ].filter(Boolean).join(isRTL ? "\u200F · \u200F" : " · ");
  return (
    <Pressable
      testID={`lc-pick-${donor._id}`}
      accessibilityRole={radio ? "radio" : "checkbox"}
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={[donor.fullName, sub, unit ? t("lc2UnitN").replace("{n}", String(unit)) : ""].filter(Boolean).join(", ")}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: row, alignItems: "center", gap: 12, borderWidth: chosen ? 2 : 1, borderColor: chosen ? d.teal : d.border, backgroundColor: chosen ? d.tealTint : d.surface, borderRadius: 16, padding: chosen ? 11 : 12, opacity: pressed ? 0.85 : 1 })}
    >
      <InitialsAvatar name={donor.fullName} size={42} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="body" weight="bold" numberOfLines={1} style={{ color: d.ink, textAlign: align }}>{donor.fullName}</AppText>
        <AppText variant="caption" numberOfLines={2} style={{ color: d.text2, textAlign: align }}>{sub}</AppText>
        <AppText variant="caption" numberOfLines={2} style={{ color: d.muted, textAlign: align }}>{lifecycleLine(donor.lifecycle, (k) => t(k as TranslationKey))}</AppText>
      </View>
      {unit ? <AppText variant="caption" weight="bold" style={{ color: d.teal }}>{t("lc2UnitN").replace("{n}", String(unit))}</AppText> : null}
      <Icon name={radio ? (chosen ? "radio-button-on" : "radio-button-off") : chosen ? "checkmark-circle" : "ellipse-outline"} size={24} color={chosen ? d.teal : d.dot} />
    </Pressable>
  );
});
