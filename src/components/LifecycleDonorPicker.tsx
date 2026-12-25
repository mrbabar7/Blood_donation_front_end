// Suggested donors for a Streak (C2 p.20; boards 07, 18): the server's list of donors
// who can take a request now, fewest open requests first. Multi mode (a new
// campaign): N donors, each selectable; Show More replaces the unselected ones and
// keeps N. Single mode (the guided replacement offer, H.4): radio choice.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import AppText from "./AppText";
import AppButton from "./AppButton";
import Icon from "./Icon";
import { BloodTag } from "./DesignKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { requestsV2Api, type LcSuggestedDonor } from "../api/requests";
import { showMore, type Pick } from "../utils/lifecycleCampaignModel";
import { lifecycleLine } from "../utils/lifecycleListModel";

type Props = {
  mode: "multi" | "single";
  /** How many donors to show (multi: the Units still without a donor). */
  count: number;
  /** A campaign that exists (replacement) or the blood group and city of a new one. */
  requestId?: string;
  bloodGroup?: string;
  city?: string;
  /** Donors never to show (e.g. the donor already chosen from a profile). */
  exclude?: string[];
  onChange: (ids: string[], donors: LcSuggestedDonor[]) => void;
};

export default function LifecycleDonorPicker({ mode, count, requestId, bloodGroup, city, exclude = [], onChange }: Props) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const [donors, setDonors] = useState<Record<string, LcSuggestedDonor>>({});
  const [list, setList] = useState<Pick[]>([]);
  const [loading, setLoading] = useState(false);
  const [nextSkip, setNextSkip] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const excludeKey = exclude.join(",");
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const load = useCallback(
    async (skip: number, n: number) => {
      const res = await requestsV2Api.suggestions({ requestId, bloodGroup, city, count: n, skip, exclude: excludeKey ? excludeKey.split(",") : [] });
      return res.data;
    },
    [requestId, bloodGroup, city, excludeKey],
  );

  // (Re)load the first page whenever what we suggest for changes.
  useEffect(() => {
    if (count <= 0 || (!requestId && !bloodGroup)) {
      setList([]);
      onChangeRef.current([], []);
      return;
    }
    let alive = true;
    setLoading(true);
    setFailed(false);
    load(0, count)
      .then((data) => {
        if (!alive) return;
        setDonors(Object.fromEntries(data.donors.map((x) => [x._id, x])));
        const picks = data.donors.map((x) => ({ id: x._id, selected: mode === "multi" }));
        setList(picks);
        setNextSkip(data.nextSkip);
        onChangeRef.current(picks.filter((p) => p.selected).map((p) => p.id), data.donors.filter(() => mode === "multi"));
      })
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [load, count, mode, requestId, bloodGroup]);

  const send = (picks: Pick[], known: Record<string, LcSuggestedDonor>) => {
    const ids = picks.filter((p) => p.selected).map((p) => p.id);
    onChange(ids, ids.map((id) => known[id]).filter(Boolean));
  };

  const toggle = (id: string) => {
    const next = list.map((p) => (mode === "single" ? { ...p, selected: p.id === id } : p.id === id ? { ...p, selected: !p.selected } : p));
    setList(next);
    send(next, donors);
  };

  const more = async () => {
    if (nextSkip == null) return;
    setLoading(true);
    try {
      const need = list.filter((p) => !p.selected).length || 1;
      const data = await load(nextSkip, need);
      const known = { ...donors, ...Object.fromEntries(data.donors.map((x) => [x._id, x])) };
      setDonors(known);
      const next = showMore(list, data.donors.map((x) => x._id));
      setList(next);
      setNextSkip(data.nextSkip);
      send(next, known);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !list.length) return <ActivityIndicator color={d.teal} style={{ marginVertical: 12 }} />;
  if (failed && !list.length) return <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{tr("lc2SuggestFailed")}</AppText>;
  if (!list.length) return <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{tr("lc2SuggestNone")}</AppText>;

  return (
    <View style={{ gap: 8 }} testID="lc-donor-picker">
      {list.map((p) => {
        const x = donors[p.id];
        if (!x) return null;
        return (
          <Pressable
            key={p.id}
            testID={`lc-pick-${p.id}`}
            accessibilityRole={mode === "single" ? "radio" : "checkbox"}
            accessibilityState={{ checked: p.selected }}
            onPress={() => toggle(p.id)}
            style={{ flexDirection: row, alignItems: "center", gap: 10, borderWidth: p.selected ? 2 : 1, borderColor: p.selected ? d.teal : d.border, backgroundColor: d.surface, borderRadius: 14, padding: 10 }}
          >
            <Icon name={mode === "single" ? (p.selected ? "radio-button-on" : "radio-button-off") : p.selected ? "checkbox" : "square-outline"} size={20} color={p.selected ? d.teal : d.muted} />
            <BloodTag group={x.bloodType} />
            <View style={{ flex: 1 }}>
              <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }} numberOfLines={1}>{x.fullName}</AppText>
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }} numberOfLines={1}>
                {[x.district, lifecycleLine(x.lifecycle, tr)].filter(Boolean).join(" · ")}
              </AppText>
            </View>
          </Pressable>
        );
      })}
      {nextSkip != null ? (
        <AppButton testID="lc-show-more" label={tr("lc2ShowMore")} variant="outline" height={42} isLoading={loading} onPress={more} />
      ) : null}
    </View>
  );
}
