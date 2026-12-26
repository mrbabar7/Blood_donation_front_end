// The one location form of the app: two ways to fill it in (where the person is now, or by
// hand), what the phone is doing, what went wrong and what to do about it, then the province,
// the city and, where a form needs it, the address line. All rules are in src/location; screens
// only read `form.value`.
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, TextInput, useWindowDimensions, View } from "react-native";
import AppText from "../AppText";
import Dropdown from "../Dropdown";
import FadeUp from "../FadeUp";
import Icon from "../Icon";
import LifecycleButton from "../LifecycleButton";
import { useDesign } from "../../theme/redesign";
import { textStyle } from "../../theme/typography";
import { useLanguage } from "../../context/LanguageContext";
import type { LocationFormApi } from "../../hooks/useLocationForm";
import type { LocateProblem, LocateStage, PlaceErrors } from "../../location/form";
import { isUnreadableAddress } from "../../location/resolve";
import { settingsFor } from "../../location/device";
import { PROBLEM_TEXT, problemBody } from "../../location/problems";
import AddressPreview from "./AddressPreview";

/** After this long without a position, the form says why it can take a while. */
const SLOW_MS = 7000;
const STAGES: LocateStage[] = ["permission", "position", "address"];

/** Trying again from the same place gives the same answer. */
const FINAL: LocateProblem[] = ["outside", "not_covered", "no_city"];

export function MethodCard({ icon, title, sub, selected, busy, onPress, testID }: {
  icon: React.ComponentProps<typeof Icon>["name"];
  title: string;
  sub: string;
  selected: boolean;
  busy?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={`${title}. ${sub}`}
      accessibilityState={{ checked: selected, selected, busy }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        gap: 12,
        minHeight: 72,
        borderRadius: 18,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? d.teal : d.border,
        backgroundColor: selected ? d.tealTint : d.surface,
        padding: selected ? 11 : 12,
        opacity: pressed ? 0.88 : 1,
      })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: selected ? d.teal : d.tealTint, alignItems: "center", justifyContent: "center" }}>
        {busy ? <ActivityIndicator size="small" color={selected ? d.onTeal : d.teal} /> : <Icon name={icon} size={22} color={selected ? d.onTeal : d.teal} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{title}</AppText>
        <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{sub}</AppText>
      </View>
      <Icon name={selected ? "radio-button-on" : "radio-button-off"} size={22} color={selected ? d.teal : d.dot} />
    </Pressable>
  );
}

function Panel({ tone, icon, title, children, testID }: { tone: "ok" | "warn" | "calm"; icon: React.ReactNode; title: string; children?: React.ReactNode; testID?: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const c = { ok: [d.okBg, d.okBorder, d.okText], warn: [d.warnBg, d.warnBorder, d.warnText], calm: [d.segment, d.border, d.ink] }[tone];
  return (
    <View testID={testID} accessibilityLiveRegion="polite" style={{ backgroundColor: c[0], borderWidth: 1, borderColor: c[1], borderRadius: 16, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
        {icon}
        <AppText variant="label" weight="bold" style={{ color: c[2], flex: 1, textAlign: isRTL ? "right" : "left" }}>{title}</AppText>
      </View>
      {children}
    </View>
  );
}

export default function LocationFields({ form, errors = {}, messages = {}, maxLength = 200, preview, title, children }: {
  form: LocationFormApi;
  /** Shown once the person has tried to save. */
  errors?: PlaceErrors;
  /** Messages already in words, from the server. */
  messages?: Partial<Record<keyof PlaceErrors, string>>;
  /** Of the address line. */
  maxLength?: number;
  /** Shows the finished address under the fields. */
  preview?: boolean;
  /** The question above the two ways; null leaves it out. */
  title?: string | null;
  /** Under the fields (the map). */
  children?: React.ReactNode;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const narrow = useWindowDimensions().width < 360;
  const { state, value, busy, withLine, regions, provinceLabel, cityLabel } = form;
  const { method, stage, problem, found, before, switched } = state;
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const live = method === "live" && !found?.pinned;
  const started = method !== null || !!(value.province || value.city);

  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (stage !== "position") return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [stage]);

  const note = (text: string, color: string = d.text2, strong = false) => (
    <AppText variant="bodySmall" weight={strong ? "semibold" : undefined} style={{ color, textAlign: align }}>{text}</AppText>
  );
  const buttons = (list: { key: string; label: string; onPress: () => void; main?: boolean }[]) => (
    <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
      {list.map((b) => (
        <LifecycleButton key={b.key} testID={`loc-${b.key}`} label={b.label} kind={b.main ? "primary" : "outline"} onPress={b.onPress} style={{ flexGrow: 1, flexShrink: 1, flexBasis: narrow ? "100%" : "40%" }} />
      ))}
    </View>
  );

  const progress = stage ? (
    <Panel testID="loc-progress" tone="calm" icon={<ActivityIndicator size="small" color={d.teal} />} title={t(stage === "permission" ? "locStagePermission" : stage === "position" ? "locStagePosition" : withLine ? "locStageAddress" : "locStageArea")}>
      <View accessible={false} style={{ flexDirection: row, gap: 4 }}>
        {STAGES.map((s, i) => (
          <View key={s} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= STAGES.indexOf(stage) ? d.teal : d.track }} />
        ))}
      </View>
      {slow ? note(t("locSlow")) : null}
      {buttons([{ key: "cancel", label: t("locCancel"), onPress: form.cancel }])}
    </Panel>
  ) : null;

  const openSettings = problem ? settingsFor(problem) : null;
  const failed = problem && !stage ? (
    <Panel testID={`loc-problem-${problem}`} tone="warn" icon={<Icon symbol="warning" size={18} color={d.warnIcon} />} title={t(PROBLEM_TEXT[problem])}>
      {note(t(problemBody(problem)), d.warnText)}
      {value.province || value.city ? note(t("locNothingChanged"), d.warnText, true) : null}
      {buttons([
        ...(openSettings ? [{ key: "settings", label: t("locOpenSettings"), onPress: openSettings, main: true }] : []),
        ...(FINAL.includes(problem) ? [] : [{ key: "retry", label: t("locTryAgain"), onPress: form.useCurrent, main: !openSettings }]),
        ...(method === "manual" ? [] : [{ key: "by-hand", label: t("locEnterMyself"), onPress: form.useManual, main: FINAL.includes(problem) }]),
      ])}
    </Panel>
  ) : null;

  const undo = before ? { key: "undo", label: t("locUndo"), onPress: form.undo } : null;
  const done = !stage && !problem && found ? (
    <Panel testID="loc-done" tone="ok" icon={<Icon symbol="checkCircle" size={18} color={d.okIcon} />} title={t(found.pinned ? "locDonePin" : "locDone")}>
      {note(
        t(found.distanceKm < 1 ? "locNearestCityHere" : "locNearestCity")
          .replace("{city}", cityLabel(found.province, found.city))
          .replace("{km}", `\u200E${found.distanceKm < 10 ? found.distanceKm.toFixed(1) : Math.round(found.distanceKm)}\u200E`),
        d.okText,
        true,
      )}
      {note(t(withLine && found.detail === "area" ? "locOnlyArea" : found.approximate ? "locRough" : "locCheck"), d.okText)}
      {undo || !found.pinned ? buttons([...(undo ? [undo] : []), ...(found.pinned ? [] : [{ key: "again", label: t("locAgain"), onPress: form.useCurrent }])]) : null}
    </Panel>
  ) : null;

  const quiet = !stage && !problem && !found ? (
    live ? (
      <Panel testID="loc-saved-live" tone="calm" icon={<Icon name="navigate-outline" size={18} color={d.teal} />} title={t("locSavedLive")} />
    ) : switched ? (
      <Panel testID="loc-switched" tone="calm" icon={<Icon name="create-outline" size={18} color={d.teal} />} title={t(switched === "blank" ? "locSwitchedBlank" : "locSwitchedBack")}>
        {undo ? buttons([undo]) : null}
      </Panel>
    ) : null
  ) : null;

  const label = (text: string) => <AppText variant="label" weight="semibold" style={{ color: d.ink, textAlign: align }}>{text}</AppText>;
  const under = (error: string | null, hint?: string) =>
    error ? (
      <View style={{ flexDirection: row, alignItems: "flex-start", gap: 5 }}>
        <Icon symbol="error" size={14} color={d.red} />
        <AppText accessibilityLiveRegion="polite" variant="bodySmall" style={{ color: d.red, textAlign: align, flex: 1 }}>{error}</AppText>
      </View>
    ) : hint ? (
      <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{hint}</AppText>
    ) : null;
  const provinces = form.only ? regions.provinces.filter((p) => form.only!.includes(p)) : regions.provinces;
  const errorText = {
    province: errors.province ? t(errors.province === "required" ? "locErrProvince" : "locErrProvinceGone") : messages.province || null,
    city: errors.city ? t(errors.city === "required" ? "locErrCity" : "locErrCityGone") : messages.city || null,
    line: errors.addressLine ? t(errors.addressLine === "required" ? "locErrLine" : "locErrLineCode") : messages.addressLine || null,
  };
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ gap: 12 }}>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {title === null ? null : label(title ?? t(withLine ? "locHow" : "locHowArea"))}
        <MethodCard testID="loc-live" icon="locate-outline" title={t("locLiveTitle")} sub={t(withLine ? "locLiveSub" : "locLiveSubArea")} selected={live} busy={busy} onPress={() => !busy && form.useCurrent()} />
        {progress}
        {failed}
        <MethodCard testID="loc-manual" icon="create-outline" title={t("locManualTitle")} sub={t(withLine ? "locManualSub" : "locManualSubArea")} selected={method === "manual"} onPress={() => (method !== "manual" || busy || problem) && form.useManual()} />
      </View>
      {done ? <FadeUp key={`${found!.coords.latitude},${found!.coords.longitude}`}>{done}</FadeUp> : quiet}

      {started ? (
        <FadeUp>
          <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 14, opacity: busy ? 0.5 : 1 }}>
            <View style={{ gap: 5 }}>
              {label(t("provinceLabel"))}
              <Dropdown compact label={t("provinceLabel")} placeholder={t("locProvincePlaceholder")} value={value.province || null} options={provinces} optionLabel={provinceLabel} onSelect={form.setProvince} disabled={busy} error={!!errorText.province} />
              {under(errorText.province)}
            </View>
            <View style={{ gap: 5 }}>
              {label(t("cityLabel"))}
              <Dropdown compact label={t("cityLabel")} placeholder={t("locCityPlaceholder")} value={value.city || null} options={regions.cities[value.province] ?? []} optionLabel={(c) => cityLabel(value.province, c)} onSelect={form.setCity} disabled={busy || !value.province} error={!!errorText.city} />
              {under(errorText.city, value.province && !value.city ? t("locCityHint") : undefined)}
            </View>
            {withLine ? (
              <View style={{ gap: 5 }}>
                {label(t("addressLineLabel"))}
                <TextInput
                  testID="loc-line"
                  accessibilityLabel={t("addressLineLabel")}
                  value={value.addressLine}
                  onChangeText={form.setAddressLine}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  editable={!busy}
                  multiline
                  maxLength={maxLength}
                  placeholder={t("locLinePlaceholder")}
                  placeholderTextColor={d.muted}
                  style={{ minHeight: 76, borderWidth: 1, borderRadius: 14, borderColor: errorText.line ? d.red : focused ? d.teal : d.border, backgroundColor: d.surface, paddingHorizontal: 14, paddingVertical: 12, ...textStyle("body", "medium"), lineHeight: isRTL ? 26 : 20, color: d.ink, textAlign: align, textAlignVertical: "top" }}
                />
                {under(errorText.line, t("locLineHint"))}
              </View>
            ) : null}
          </View>
        </FadeUp>
      ) : null}

      {children}
      {preview && value.province && value.city && (!withLine || !isUnreadableAddress(value.addressLine)) ? (
        <View style={{ gap: 6 }}>
          {label(t("locPreview"))}
          <AddressPreview province={provinceLabel(value.province)} city={cityLabel(value.province, value.city)} addressLine={value.addressLine.trim()} />
        </View>
      ) : null}
    </View>
  );
}
