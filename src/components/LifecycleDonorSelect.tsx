// Choosing donors (C2 p.20; boards 07, 18, H.4): the server's donors who can take this
// request now. Three uses of one list:
//   units      a Streak or a multi-unit Appointment: one donor per Unit, with a place for
//              every Unit, Select all, change and remove
//   candidates several donors asked for the same Unit
//   one        a single donor for one Unit (Find Another Donor)
// The screen keeps the chosen donors; src/utils/donorSelection.ts holds the rules.
import React, { useCallback, useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import FadeUp from "./FadeUp";
import Icon from "./Icon";
import InitialsAvatar from "./InitialsAvatar";
import LifecycleButton from "./LifecycleButton";
import LifecycleMoreDonors from "./LifecycleMoreDonors";
import LifecycleUnitSlots from "./LifecycleUnitSlots";
import Skeleton from "./Skeleton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { requestsV2Api, type LcSuggestedDonor } from "../api/requests";
import { useDonorPages } from "../hooks/useDonorPages";
import { useDonorPicking } from "../hooks/useDonorPicking";
import { useNearEnd } from "../hooks/useNearEnd";
import { DONOR_PAGE } from "../utils/donorPager";
import type { PickedDonor } from "../utils/donorSelection";
import { lifecycleLine } from "../utils/lifecycleListModel";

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

const asPicked = (list: LcSuggestedDonor[]): PickedDonor[] => list.map((x) => ({ id: x._id, name: x.fullName }));

export default function LifecycleDonorSelect({ mode, units = 1, requestId, bloodGroup, addressId, value, onChange, limitLeft, reloadKey = 0 }: Props) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  // Another request, blood group or address is another list: it starts at its first page
  const list = useDonorPages<LcSuggestedDonor>([requestId, bloodGroup, addressId].join("|"), async (cursor, signal) =>
    (await requestsV2Api.suggestions({ requestId, bloodGroup, addressId, count: DONOR_PAGE, cursor: cursor ?? undefined }, signal)).data,
  );
  const { donors, status, refresh } = list;
  const first = useRef(reloadKey);
  useEffect(() => {
    if (first.current === reloadKey) return;
    first.current = reloadKey;
    refresh();
  }, [reloadKey, refresh]);
  const end = useNearEnd(list.nearEnd);

  const isChosen = (id: string) => value.some((x) => x.id === id);
  const inList = value.filter((x) => donors.some((y) => y._id === x.id)).length;
  const counted = list.hasMore ? list.total : donors.length;
  const known = status !== "ready" || counted == null ? null : Math.max(0, counted - inList);
  const picking = useDonorPicking({
    units: mode === "one" ? 1 : mode === "units" ? units : null,
    limitLeft: mode === "one" ? null : limitLeft,
    value,
    onChange,
    known,
    eligible: asPicked(donors),
    fill: async (count) => {
      const open = (pool: LcSuggestedDonor[]) => pool.filter((x) => !isChosen(x._id)).length;
      return asPicked((await list.fill((pool) => open(pool) >= count - value.length)) ?? donors);
    },
  });
  const { tap } = picking;
  const pick = useCallback((x: LcSuggestedDonor) => tap({ id: x._id, name: x.fullName }), [tap]);

  return (
    <View testID="lc-donor-select" style={{ gap: 12 }}>
      {mode === "units" ? (
        <LifecycleUnitSlots units={units} value={value} picking={picking} canSelectAll={status !== "loading" && known !== 0 && donors.length > 0} />
      ) : mode === "candidates" && value.length ? (
        <View testID="lc-chosen" accessibilityLiveRegion="polite" style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
          {value.map((x) => (
            <Pressable
              key={x.id}
              testID={`lc-chosen-${x.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${t("lc2RemoveDonor")} ${x.name}`}
              onPress={() => picking.remove(x.id)}
              style={{ flexDirection: row, alignItems: "center", gap: 6, minHeight: 44, maxWidth: "100%", borderRadius: 999, borderWidth: 1, borderColor: d.teal, backgroundColor: d.tealTint, paddingHorizontal: 12 }}
            >
              <AppText variant="label" weight="semibold" numberOfLines={1} style={{ color: d.ink, flexShrink: 1 }}>{x.name || t("lc2Donor")}</AppText>
              <Icon symbol="close" size={16} color={d.teal} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {mode === "candidates" && picking.fullNote ? (
        <AppText testID="lc-full-note" accessibilityRole="alert" variant="bodySmall" weight="semibold" style={{ color: d.warnText, textAlign: align }}>{t("selLimit").replace("{n}", String(picking.cap))}</AppText>
      ) : null}

      {status === "loading" ? (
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
      ) : status === "error" ? (
        <View testID="lc-donors-error" style={{ gap: 10, alignItems: "center", paddingVertical: 12 }}>
          <AppText variant="bodySmall" style={{ color: d.text2, textAlign: "center" }}>{t("lc2SuggestFailed")}</AppText>
          <LifecycleButton testID="lc-donors-retry" label={t("retryLabel")} onPress={list.retry} style={{ paddingHorizontal: 24 }} />
        </View>
      ) : !donors.length ? (
        <View testID="lc-donors-empty" style={{ gap: 8, alignItems: "center", paddingVertical: 12 }}>
          <Icon symbol="search" size={26} color={d.muted} />
          <AppText variant="bodySmall" style={{ color: d.text2, textAlign: "center" }}>{t("lc2SuggestNone")}</AppText>
        </View>
      ) : (
        <View accessibilityRole={mode === "one" ? "radiogroup" : undefined} style={{ gap: 10 }}>
          {donors.map((x, i) => (
            <FadeUp key={x._id} delay={i < DONOR_PAGE ? i * 30 : 0}>
              <DonorOption donor={x} chosen={isChosen(x._id)} unit={mode === "units" ? value.findIndex((y) => y.id === x._id) + 1 : 0} radio={mode === "one"} onPick={pick} />
            </FadeUp>
          ))}
          <View ref={end} collapsable={false}>
            <LifecycleMoreDonors more={list.more} hasMore={list.hasMore} shown={donors.length} onMore={list.showMore} />
          </View>
        </View>
      )}
    </View>
  );
}

const DonorOption = React.memo(function DonorOption({ donor, chosen, unit, radio, onPick }: { donor: LcSuggestedDonor; chosen: boolean; unit: number; radio: boolean; onPick: (donor: LcSuggestedDonor) => void }) {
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
      onPress={() => onPick(donor)}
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
