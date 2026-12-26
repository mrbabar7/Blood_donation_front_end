// The donors chosen for the Units of a request: how many, how many are still needed, and
// a place for every Unit to change or remove its donor. Used by Guided Search, by a new
// request and when open Units get donors.
import React from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import LifecycleButton from "./LifecycleButton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import type { DonorPicking } from "../hooks/useDonorPicking";
import type { PickedDonor } from "../utils/donorSelection";

/** Empty places drawn; a long appointment says how many more there are. */
const EMPTY_SHOWN = 8;

export function UnitProgress({ chosen, units, percent }: { chosen: number; units: number; percent: number }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const label = t("selCount").replace("{n}", String(chosen)).replace("{units}", String(units));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: units, now: chosen }} style={{ flexDirection: isRTL ? "row-reverse" : "row", height: 6, borderRadius: 3, backgroundColor: d.track, overflow: "hidden" }}>
      <View style={{ width: `${percent}%`, backgroundColor: d.teal, borderRadius: 3 }} />
    </View>
  );
}

export default function LifecycleUnitSlots({ units, value, picking, canSelectAll }: { units: number; value: PickedDonor[]; picking: DonorPicking; canSelectAll: boolean }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [name, v]) => s.split(`{${name}}`).join(String(v)), t(k as TranslationKey));
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const { status, target, fullNote, cap } = picking;
  const empty = Math.max(0, units - value.length);
  return (
    <View testID="lc-unit-slots" style={{ gap: 10, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 18, padding: 14 }}>
      <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <AppText testID="lc-selected-count" accessibilityLiveRegion="polite" variant="body" weight="bold" style={{ color: d.ink, textAlign: align, flex: 1 }}>
          {tr("selCount", { n: value.length, units })}
        </AppText>
        {value.length && (status.full || !canSelectAll) ? (
          <LifecycleButton testID="lc-clear-all" label={t("selClear")} onPress={picking.clear} />
        ) : (
          <LifecycleButton testID="lc-select-all" label={t("selAll")} busy={picking.filling} disabled={!canSelectAll} onPress={picking.chooseAll} />
        )}
      </View>
      <UnitProgress chosen={value.length} units={units} percent={status.percent} />
      {/* One place per Unit: a chosen donor can be changed or removed */}
      <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
        {value.map((x, i) => {
          const on = x.id === target?.id;
          return (
            <Pressable
              key={x.id}
              testID={`lc-slot-${i + 1}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={tr("selSlotDonor", { n: i + 1, name: x.name })}
              onPress={() => picking.replace(x.id)}
              style={({ pressed }) => ({ flexDirection: row, alignItems: "center", gap: 6, minHeight: 44, maxWidth: "100%", borderRadius: 999, borderWidth: on ? 2 : 1, borderColor: d.teal, backgroundColor: d.tealTint, paddingHorizontal: 10, opacity: pressed ? 0.8 : 1 })}
            >
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: d.teal, alignItems: "center", justifyContent: "center" }}>
                <AppText variant="caption" weight="bold" maxFontSizeMultiplier={1} style={{ color: d.onTeal }}>{String(i + 1)}</AppText>
              </View>
              <AppText variant="label" weight="semibold" numberOfLines={1} style={{ color: d.ink, flexShrink: 1 }}>{x.name.split(" ")[0] || t("lc2Donor")}</AppText>
              <Icon symbol="swapHoriz" size={16} color={d.teal} />
            </Pressable>
          );
        })}
        {Array.from({ length: Math.min(empty, EMPTY_SHOWN) }, (_, i) => value.length + i + 1).map((n) => (
          <View key={n} accessible accessibilityLabel={tr("selSlotOpen", { n })} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderStyle: "dashed", borderColor: d.dot, alignItems: "center", justifyContent: "center" }}>
            <AppText variant="label" weight="semibold" style={{ color: d.muted }}>{String(n)}</AppText>
          </View>
        ))}
        {empty > EMPTY_SHOWN ? (
          <View style={{ height: 44, justifyContent: "center" }}>
            <AppText variant="label" weight="semibold" style={{ color: d.muted }}>{`\u200E+${empty - EMPTY_SHOWN}\u200E`}</AppText>
          </View>
        ) : null}
      </View>
      {target ? (
        <View testID="lc-replace-bar" accessibilityLiveRegion="polite" style={{ gap: 8, backgroundColor: d.infoBg, borderWidth: 1, borderColor: d.infoBorder, borderRadius: 14, padding: 12 }}>
          <AppText variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>{tr("selReplaceHint", { name: target.name, n: value.indexOf(target) + 1 })}</AppText>
          <View style={{ flexDirection: row, gap: 8 }}>
            <LifecycleButton testID="lc-replace-remove" kind="ending" label={t("lc2RemoveDonor")} onPress={() => picking.remove(target.id)} style={{ flex: 1 }} />
            <LifecycleButton testID="lc-replace-cancel" label={t("selKeep")} onPress={() => picking.replace(null)} style={{ flex: 1 }} />
          </View>
        </View>
      ) : fullNote ? (
        <AppText testID="lc-full-note" accessibilityRole="alert" variant="bodySmall" weight="semibold" style={{ color: d.warnText, textAlign: align }}>{status.open ? tr("selLimit", { n: cap }) : t("selFull")}</AppText>
      ) : status.note ? (
        <AppText testID={`lc-note-${status.note.key}`} variant="bodySmall" style={{ color: status.open ? d.warnText : d.okText, textAlign: align }}>{tr(status.note.key, status.note.vars)}</AppText>
      ) : (
        <AppText testID="lc-open-units" variant="caption" style={{ color: d.muted, textAlign: align }}>{status.open === 1 ? t("selOpenOne") : tr("selOpen", { n: status.open })}</AppText>
      )}
    </View>
  );
}
