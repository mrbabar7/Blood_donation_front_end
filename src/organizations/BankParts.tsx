// The pieces of the pages for people who need blood: the box laid out like the label on a bag,
// the blood group grid, fields, notes and the steps of a request.
import React from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOrgText } from "../i18n/organizationTranslations";
import { useLanguage } from "../context/LanguageContext";
import { dayMonth, lang } from "../utils/lifecycleTime";
import { inputStyle } from "../theme/typography";
import { F } from "../theme/fonts";
import { BankText, LineIcon, useBankLook, type LineIconName } from "./BankKit";
import { BLOOD_GROUPS } from "./bloodStock";
import { dayAndTime, type TrackStep } from "./bloodRequests";
import { groupSign } from "./finder";
import { useStockText } from "./BloodStockParts";
import { pktToday } from "./workspace";

/** One blood group and component, like the label on a bag. */
export function BagBox({ group, title, line, pill }: { group: string; title: string; line: string; pill?: React.ReactNode }) {
  const { c, row, isRTL } = useBankLook();
  return (
    <View style={[styles.bag, { flexDirection: row, borderColor: c.ink, backgroundColor: c.surface }]}>
      <View style={[styles.bagGroup, { borderColor: c.ink }, isRTL ? { borderLeftWidth: 1.5 } : { borderRightWidth: 1.5 }]}>
        <BankText style={styles.bagGroupText} color={c.ink} maxFontSizeMultiplier={1.1}>{groupSign(group)}</BankText>
      </View>
      <View style={styles.bagBody}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
          <BankText size="strong" style={{ flex: 1 }}>{title}</BankText>
          {pill}
        </View>
        <BankText size="small">{line}</BankText>
      </View>
    </View>
  );
}

/** The eight blood groups. Tapping the chosen one again clears it when `clearable`. */
export function GroupGrid({ value, onChange, clearable = false }: { value: string; onChange: (group: string) => void; clearable?: boolean }) {
  const { c, row } = useBankLook();
  return (
    <View style={[styles.grid, { flexDirection: row }]}>
      {BLOOD_GROUPS.map((g) => {
        const on = g === value;
        return (
          <Pressable key={g} onPress={() => onChange(on && clearable ? "" : g)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={g} style={({ pressed }) => [styles.group, { backgroundColor: on ? c.maroon : c.surface, borderColor: on ? c.maroon : c.line, opacity: pressed ? 0.8 : 1 }]}>
            <BankText style={styles.groupText} color={on ? "#FFFFFF" : c.ink} maxFontSizeMultiplier={1.2}>{groupSign(g)}</BankText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function BankChip({ label, on = false, icon, onPress, accessibilityLabel }: { label: string; on?: boolean; icon?: LineIconName; onPress: () => void; accessibilityLabel?: string }) {
  const { c, row } = useBankLook();
  const ink = on ? c.maroonInk : c.ink;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={accessibilityLabel ?? label} style={({ pressed }) => [styles.chip, { flexDirection: row, backgroundColor: on ? c.maroonTint : c.surface, borderColor: on ? c.maroonInk : c.line, opacity: pressed ? 0.8 : 1 }]}>
      {!!icon && <LineIcon name={icon} size={17} color={ink} />}
      <BankText size="place" color={ink} style={{ fontSize: 14 }}>{label}</BankText>
    </Pressable>
  );
}

/** Chips to choose one of, with an optional name above and an error below. */
export function BankChoice({ label, options, value, onSelect, error }: { label?: string; options: { id: string; label: string; icon?: LineIconName }[]; value: string; onSelect: (id: string) => void; error?: string }) {
  const { row } = useBankLook();
  return (
    <View style={{ gap: 6 }}>
      {!!label && <FieldName text={label} />}
      <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => <BankChip key={o.id} label={o.label} icon={o.icon} on={o.id === value} onPress={() => onSelect(o.id)} />)}
      </View>
      <BankError text={error} />
    </View>
  );
}

export const FieldName = ({ text }: { text: string }) => <BankText size="place" style={{ fontSize: 14 }}>{text}</BankText>;

/** An error found on this phone is a text key; one from the server is a sentence. */
export function BankError({ text }: { text?: string }) {
  const { c } = useBankLook();
  const { t } = useStockText();
  return text ? <BankText size="small" color={c.maroonInk} accessibilityLiveRegion="polite" style={{ fontFamily: F.sansSemi }}>{text.includes(" ") ? text : t(text)}</BankText> : null;
}

export function BankField({ label, hint, icon, error, multiline, ...input }: { label: string; hint?: string; icon?: LineIconName; error?: string } & Pick<React.ComponentProps<typeof TextInput>, "value" | "onChangeText" | "keyboardType" | "maxLength" | "multiline" | "autoFocus" | "placeholder" | "autoCapitalize" | "autoCorrect" | "onBlur">) {
  const { c, align, row } = useBankLook();
  return (
    <View style={{ gap: 6 }}>
      <FieldName text={label} />
      <View style={[styles.field, { flexDirection: row, backgroundColor: c.surface, borderColor: error ? c.maroonInk : c.field }]}>
        <TextInput {...input} multiline={multiline} accessibilityLabel={label} placeholderTextColor={c.muted} style={[styles.input, multiline && styles.lines, { color: c.ink, textAlign: align }]} />
        {!!icon && <LineIcon name={icon} size={20} color={c.muted} />}
      </View>
      <BankError text={error} />
      {!!hint && !error && <BankText size="small" color={c.muted}>{hint}</BankText>}
    </View>
  );
}

/** Minus, the number of units, plus. With `text` it steps through anything else in order. */
export function UnitStepper({ value, min = 1, max, onChange, text, id = "units", less, more }: { value: number; min?: number; max: number; onChange: (n: number) => void; text?: string; id?: string; less?: string; more?: string }) {
  const { c, row } = useBankLook();
  const { t: appText } = useLanguage();
  const button = (sign: string, to: number, label: string, testID: string) => {
    const off = to < min || to > max;
    return (
      <Pressable testID={testID} onPress={() => onChange(to)} disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} style={({ pressed }) => [styles.step, { backgroundColor: c.surface, borderColor: c.line, opacity: off ? 0.4 : pressed ? 0.7 : 1 }]}>
        <BankText size="strong" style={{ textAlign: "center" }} maxFontSizeMultiplier={1.1}>{sign}</BankText>
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
      {button("\u2212", value - 1, less ?? appText("newFewerUnits"), `${id}-minus`)}
      <BankText testID={id} accessibilityLiveRegion="polite" style={text === undefined ? styles.units : styles.stepText} color={c.ink} maxFontSizeMultiplier={1.1}>{text ?? value}</BankText>
      {button("+", value + 1, more ?? appText("newMoreUnits"), `${id}-plus`)}
    </View>
  );
}

export function BankNote({ text, icon, tone = "info" }: { text: string; icon: LineIconName; tone?: "info" | "warn" | "good" }) {
  const { c, row } = useBankLook();
  const [bg, ink] = tone === "warn" ? [c.amberTint, c.amberInk] : tone === "good" ? [c.goodTint, c.openInk] : [c.infoTint, c.infoInk];
  return (
    <View style={[styles.note, { flexDirection: row, backgroundColor: bg }]}>
      <LineIcon name={icon} size={20} color={ink} />
      <BankText color={ink} style={{ flex: 1 }}>{text}</BankText>
    </View>
  );
}

/** The main button of a page, always in reach at the bottom. */
export function BankFooter({ children }: { children: React.ReactNode }) {
  const { c } = useBankLook();
  const insets = useSafeAreaInsets();
  return <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, 8) + 12 }]}>{children}</View>;
}

/** "Today, 3:30 PM", "28 Dec, 9:00 AM". `short` leaves today out. */
export function useMoment() {
  const { t } = useOrgText();
  const { language, isRTL } = useLanguage();
  return (iso: string | null | undefined, short = false) => {
    const at = dayAndTime(iso);
    if (!at) return "";
    if (at.day === pktToday()) return short ? at.time : t("brToday", { time: at.time });
    return `${dayMonth(at.day, lang(language))}${isRTL ? "، " : ", "}${at.time}`;
  };
}

export function TrackSteps({ steps }: { steps: TrackStep[] }) {
  const { c, row } = useBankLook();
  const { t } = useStockText();
  const moment = useMoment();
  return (
    <>
      {steps.map((s, i) => (
        <View key={`${s.key}-${i}`} accessible style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
          <View style={[styles.dot, s.state === "done" ? { backgroundColor: c.maroon } : { borderWidth: s.state === "now" ? 3 : 2, borderColor: s.state === "now" ? c.maroonInk : c.line }]}>
            {s.state === "done" && <LineIcon name="check" size={16} color="#FFFFFF" weight={2.4} />}
          </View>
          <View style={{ flex: 1 }}>
            <BankText size={s.state === "next" ? "body" : "strong"} style={{ fontSize: 15 }}>{t(s.key)}</BankText>
            <BankText size="small" color={s.state === "next" ? c.muted : c.text}>{s.seenAt ? t("brSeenAt", { time: moment(s.seenAt, true) }) : s.hint ? t(s.hint, s.values) : moment(s.at)}</BankText>
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  bag: { borderWidth: 1.5, borderRadius: 10, overflow: "hidden" },
  bagGroup: { width: 76, alignItems: "center", justifyContent: "center" },
  bagGroupText: { fontFamily: F.display, fontSize: 27, lineHeight: 36, textAlign: "center" },
  bagBody: { flex: 1, gap: 5, paddingHorizontal: 12, paddingVertical: 10 },
  grid: { flexWrap: "wrap", gap: 8 },
  group: { width: "22%", flexGrow: 1, minHeight: 46, borderWidth: 1, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  groupText: { fontFamily: F.display, fontSize: 15, lineHeight: 21, textAlign: "center" },
  chip: { minHeight: 44, alignItems: "center", gap: 7, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  field: { minHeight: 50, alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14 },
  input: { ...inputStyle("body", "medium"), fontSize: 15, flex: 1, minWidth: 0, paddingVertical: 10 },
  lines: { minHeight: 90, textAlignVertical: "top" },
  step: { width: 50, height: 50, borderWidth: 1, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  units: { width: 44, fontFamily: F.display, fontSize: 22, lineHeight: 30, textAlign: "center" },
  stepText: { flex: 1, fontFamily: F.display, fontSize: 18, lineHeight: 26, textAlign: "center" },
  note: { alignItems: "flex-start", gap: 10, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  footer: { borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 12 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
