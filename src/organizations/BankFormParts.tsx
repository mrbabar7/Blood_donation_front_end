// The fields of the Blood Bank's own forms: several choices, yes or no, a date, a list to choose
// from, the opening hours and one document.
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import Dropdown from "../components/Dropdown";
import { Toggle } from "../components/DesignKit";
import LifecycleMonth from "../components/LifecycleMonth";
import LifecycleSheet from "../components/LifecycleSheet";
import { useLanguage } from "../context/LanguageContext";
import { useOrgText } from "../i18n/organizationTranslations";
import { InBloodBank } from "../theme/redesign";
import { dayMonth, lang } from "../utils/lifecycleTime";
import { BankButton, BankCard, BankHeader, BankLink, BankText, LineIcon, useBankLook } from "./BankKit";
import { BankChip, BankError, BankField, FieldName } from "./BankParts";
import { DAYS, DAY_TEXT, displayDateToIso, formatBytes, isImage, isoToDisplayDate, type Day, type FailedUpload } from "./wizard";
import { pktToday } from "./workspace";

/** Chips that can each be on or off, kept in the order of `options`. */
export function BankChoices({ options, chosen, onChange, name }: { options: string[]; chosen: string[]; onChange: (next: string[]) => void; name: (key: string) => string }) {
  const { c, row } = useBankLook();
  return (
    <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
      {options.map((key) => {
        const on = chosen.includes(key);
        return (
          <Pressable key={key} onPress={() => onChange(options.filter((x) => (x === key ? !on : chosen.includes(x))))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={name(key)} style={({ pressed }) => [styles.choice, { flexDirection: row, backgroundColor: on ? c.maroonTint : c.surface, borderColor: on ? c.maroonInk : c.line, opacity: pressed ? 0.8 : 1 }]}>
            {on && <LineIcon name="check" size={16} color={c.maroonInk} weight={2.4} />}
            <BankText size="place" color={on ? c.maroonInk : c.ink} style={{ fontSize: 14 }}>{name(key)}</BankText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function BankYesNo({ label, value, onChange, error }: { label: string; value: boolean | null; onChange: (v: boolean) => void; error?: string }) {
  const { row } = useBankLook();
  const { t } = useOrgText();
  return (
    <View style={{ gap: 6 }}>
      <FieldName text={label} />
      <View style={{ flexDirection: row, gap: 8 }}>
        <BankChip label={t("yes")} on={value === true} onPress={() => onChange(true)} />
        <BankChip label={t("no")} on={value === false} onPress={() => onChange(false)} />
      </View>
      <BankError text={error} />
    </View>
  );
}

export function BankPick({ label, error, ...list }: { label: string; error?: string } & Pick<React.ComponentProps<typeof Dropdown>, "value" | "options" | "onSelect" | "placeholder" | "disabled" | "searchable" | "optionLabel">) {
  return (
    <View style={{ gap: 6 }}>
      <FieldName text={label} />
      <InBloodBank>
        <Dropdown compact label={label} error={!!error} {...list} />
      </InBloodBank>
      <BankError text={error} />
    </View>
  );
}

/** "4 Mar 2026" */
export function useFullDay() {
  const { language } = useLanguage();
  return (iso: string | null | undefined) => (iso ? `${dayMonth(iso.slice(0, 10), lang(language))} ${iso.slice(0, 4)}` : "");
}

/** A day on a document or a bag. `past` is for one that is over (the day of issue), otherwise it lies
 *  ahead, up to `span` years away; today counts only with `today`.
 *  The value is DD/MM/YYYY, as the forms keep it. */
export function BankDateField({ label, value, onChange, past = false, today: withToday = false, span = past ? 30 : 20, error }: { label: string; value: string; onChange: (v: string) => void; past?: boolean; today?: boolean; span?: number; error?: string }) {
  const { c, row } = useBankLook();
  const { t } = useOrgText();
  const fullDay = useFullDay();
  const today = pktToday();
  const iso = displayDateToIso(value) || "";
  const [year, setYear] = useState<number | null>(null);
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: span + 1 }, (_, i) => (past ? thisYear - i : thisYear + i));
  const close = () => setYear(null);
  // The month of the day chosen before, or else the one closest to today.
  const known = iso || today;
  const month = known.startsWith(String(year)) ? known.slice(5, 7) : past ? "12" : "01";
  const first = past ? `${years[years.length - 1]}-01` : today.slice(0, 7);
  const last = past ? today.slice(0, 7) : `${years[years.length - 1]}-12`;
  const start = [first, `${year}-${month}`, last].sort()[1];
  return (
    <View style={{ gap: 6 }}>
      <FieldName text={label} />
      <Pressable onPress={() => { Keyboard.dismiss(); setYear(iso ? Number(iso.slice(0, 4)) : thisYear); }} accessibilityRole="button" accessibilityLabel={iso ? `${label}, ${fullDay(iso)}` : label} style={({ pressed }) => [styles.field, { flexDirection: row, backgroundColor: c.surface, borderColor: error ? c.maroonInk : c.field, opacity: pressed ? 0.8 : 1 }]}>
        <BankText style={{ flex: 1, fontSize: 15 }} color={iso ? c.ink : c.muted}>{fullDay(iso) || t("chooseDate")}</BankText>
        <LineIcon name="calendar" size={20} color={c.muted} />
      </Pressable>
      <BankError text={error} />
      {year !== null && (
        <LifecycleSheet visible onClose={close} testID="bank-date">
          <BankText size="header">{label}</BankText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: "row" }}>
            {years.map((y) => <BankChip key={y} label={String(y)} on={y === year} onPress={() => setYear(y)} />)}
          </ScrollView>
          <LifecycleMonth
            key={year}
            start={start}
            minMonth={first}
            maxMonth={last}
            dayTestID="bank-day"
            accent={c.maroon}
            dayLook={(day) => ({ selected: day === iso, disabled: past ? day > today : withToday ? day < today : day <= today })}
            onDay={(day) => {
              onChange(isoToDisplayDate(day));
              close();
            }}
          />
        </LifecycleSheet>
      )}
    </View>
  );
}

/** A sheet to choose one of a few things. `children` come after them. */
export function BankSheetPick({ title, options, value, onSelect, onClose, children }: { title: string; options: { id: string; label: string; text?: string }[]; value: string; onSelect: (id: string) => void; onClose: () => void; children?: React.ReactNode }) {
  const { c, row } = useBankLook();
  return (
    <LifecycleSheet visible onClose={onClose} testID="bank-pick">
      <BankText size="header">{title}</BankText>
      <BankCard style={{ gap: 0, paddingVertical: 4 }}>
        {options.map((o, i) => {
          const on = o.id === value;
          return (
            <Pressable key={o.id} onPress={() => { onClose(); if (!on) onSelect(o.id); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={[o.label, o.text].filter(Boolean).join(", ")} style={({ pressed }) => [styles.option, { flexDirection: row, borderTopWidth: i ? 1 : 0, borderTopColor: c.line, opacity: pressed ? 0.7 : 1 }]}>
              <View style={{ flex: 1 }}>
                <BankText size="place" color={on ? c.maroonInk : c.ink}>{o.label}</BankText>
                {!!o.text && <BankText size="small">{o.text}</BankText>}
              </View>
              {on && <LineIcon name="check" size={20} color={c.maroonInk} weight={2.4} />}
            </Pressable>
          );
        })}
      </BankCard>
      {children}
    </LifecycleSheet>
  );
}

/** A page that couldn't be loaded, with a way to try again. */
export function LoadFailed({ title, text, onBack, onRetry }: { title: string; text: string; onBack: () => void; onRetry: () => void }) {
  const { c } = useBankLook();
  const { t } = useOrgText();
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={title} onBack={onBack} />
      <BankCard style={{ margin: 16 }}>
        <BankText color={c.ink}>{text}</BankText>
        <BankButton label={t("tryAgain")} onPress={onRetry} />
      </BankCard>
    </View>
  );
}

type Hours = { open24h: boolean; opensAt: string; closesAt: string; operatingDays: Day[] };

/** When a branch is open. `Lock` around a part is the caller's, through `wrap`. */
export function BankHoursFields({ value, onChange, errors, onLeave, wrap = (_, part) => part }: {
  value: Hours;
  onChange: <K extends keyof Hours>(key: K, v: Hours[K]) => void;
  errors: Partial<Record<string, string>>;
  /** The person has finished typing in a field. */
  onLeave?: (key: "opensAt" | "closesAt") => void;
  wrap?: (field: "open24h" | "operatingDays", part: React.ReactNode) => React.ReactNode;
}) {
  const { row } = useBankLook();
  const { t } = useOrgText();
  return (
    <View style={{ gap: 16 }}>
      {wrap(
        "open24h",
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: row, alignItems: "center", gap: 12, minHeight: 44 }}>
            <BankText size="place" style={{ flex: 1 }}>{t("open24h")}</BankText>
            <InBloodBank><Toggle value={value.open24h} onChange={(v) => onChange("open24h", v)} /></InBloodBank>
          </View>
          {!value.open24h && (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: row, gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <BankField label={t("opensAt")} placeholder="09:00" value={value.opensAt} onChangeText={(v) => onChange("opensAt", v)} onBlur={() => onLeave?.("opensAt")} error={errors.opensAt} keyboardType="numbers-and-punctuation" maxLength={5} />
                </View>
                <View style={{ flex: 1 }}>
                  <BankField label={t("closesAt")} placeholder="21:00" value={value.closesAt} onChangeText={(v) => onChange("closesAt", v)} onBlur={() => onLeave?.("closesAt")} error={errors.closesAt} keyboardType="numbers-and-punctuation" maxLength={5} />
                </View>
              </View>
              <BankText size="small">{t("timeHint")}</BankText>
            </View>
          )}
        </View>,
      )}
      {wrap(
        "operatingDays",
        <View style={{ gap: 6 }}>
          <FieldName text={t("openingDays")} />
          <BankChoices options={[...DAYS]} chosen={value.operatingDays} onChange={(v) => onChange("operatingDays", v as Day[])} name={(k) => t(DAY_TEXT[k as Day])} />
          <BankError text={errors.operatingDays} />
        </View>,
      )}
    </View>
  );
}

type Doc = { mimeType?: string; originalName?: string; bytes?: number };

/** One document: what it is, where it stands, and the ways to add, see or change it. */
export function BankDocument({ title, hint, doc, busy = false, progress, failed, error, picture, loadPicture, onChoose, onPhoto, onRetry, onClear, onView, onRemove }: {
  title: string;
  hint: string;
  doc?: Doc | null;
  busy?: boolean;
  /** How much has left the phone, 0 to 1, when the phone can tell. */
  progress?: number;
  /** The last file that wasn't taken. Only one kept with it can be sent again. */
  failed?: FailedUpload;
  /** Why the page can't go on without it. */
  error?: string;
  /** The picture still on this phone, or else the way to fetch it. */
  picture?: string;
  loadPicture?: () => Promise<string>;
  /** Left out when the document can't be changed now. */
  onChoose?: () => void;
  onPhoto?: () => void;
  onRetry: () => void;
  onClear: () => void;
  onView: () => void;
  onRemove?: () => void;
}) {
  const { c, row } = useBankLook();
  const { t } = useOrgText();
  const [asking, setAsking] = useState(false);
  // The sheet has to be gone before the phone shows its own picker.
  const leave = (then?: () => void) => () => {
    setAsking(false);
    if (then) setTimeout(then, 400);
  };
  const problem = busy ? undefined : failed;
  const kind = doc?.mimeType === "application/pdf" ? "PDF" : t("docPhoto");
  const sending = progress !== undefined && progress < 1;
  const line = busy ? (progress === 1 ? t("uploadSaving") : sending ? t("uploadingPart", { n: Math.floor(progress * 100) }) : t("uploadingDocument")) : problem ? problem.message : doc ? t("docUploaded", { kind, size: formatBytes(doc.bytes) }) : hint;
  const name = problem?.name || (busy ? "" : doc?.originalName);
  const pickers = (
    <View style={{ flexDirection: row, gap: 12 }}>
      <BankButton kind="plain" icon="form" label={t(problem ? "chooseAnotherFile" : "chooseFile")} accessibilityLabel={`${t(problem ? "chooseAnotherFile" : "chooseFile")}, ${title}`} onPress={() => onChoose?.()} style={styles.pick} />
      <BankButton kind="plain" icon="camera" label={t("takePhoto")} accessibilityLabel={`${t("takePhoto")}, ${title}`} onPress={() => onPhoto?.()} style={styles.pick} />
    </View>
  );
  return (
    <BankCard style={problem || error ? { borderColor: c.maroonInk } : undefined}>
      <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
        <Pressable onPress={onView} disabled={!doc || busy || !!problem} accessibilityRole={doc ? "button" : undefined} accessibilityLabel={doc && !busy && !problem ? `${t("viewLabel")}, ${title}, ${line}` : undefined} style={({ pressed }) => [{ flex: 1, flexDirection: row, alignItems: "center", gap: 12, opacity: pressed ? 0.7 : 1 }]}>
          <DocumentTile key={`${doc?.originalName}-${doc?.bytes}-${picture}`} doc={problem ? null : doc} failed={!!problem} picture={problem ? undefined : picture} load={busy || problem ? undefined : loadPicture} />
          <View style={{ flex: 1, gap: 2 }}>
            <BankText size="strong">{title}</BankText>
            {!!name && <BankText size="small" color={c.ink} numberOfLines={1} ellipsizeMode="middle">{name}</BankText>}
            <View style={{ flexDirection: row, alignItems: "center", gap: 4 }}>
              {!!doc && !busy && !problem && <LineIcon name="check" size={16} color={c.openInk} weight={2.4} />}
              <BankText color={problem ? c.maroonInk : doc && !busy ? c.openInk : c.text} accessibilityLiveRegion="polite" style={{ flex: 1 }}>{line}</BankText>
            </View>
          </View>
        </Pressable>
        {busy && !sending && <ActivityIndicator color={c.maroonInk} />}
        {!!doc && !busy && !!onChoose && !problem && (
          <Pressable onPress={() => setAsking(true)} accessibilityRole="button" accessibilityLabel={`${t("replace")}, ${title}`} style={({ pressed }) => [styles.replace, { opacity: pressed ? 0.6 : 1 }]}>
            <BankText size="link" color={c.maroonInk}>{t("replace")}</BankText>
          </Pressable>
        )}
      </View>
      {busy && sending && (
        <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.floor(progress * 100) }} style={[styles.track, { flexDirection: row, backgroundColor: c.plainTint }]}>
          <View style={{ width: `${progress * 100}%`, backgroundColor: c.maroon }} />
        </View>
      )}
      {!!problem && !!problem.file && <BankButton kind="primary" label={t("tryAgain")} accessibilityLabel={`${t("tryAgain")}, ${title}`} onPress={onRetry} />}
      {!busy && !!onChoose && (!!problem || !doc) && pickers}
      {!!problem && <BankLink label={t(doc ? "keepUploadedFile" : "remove")} icon={doc ? undefined : "close"} onPress={onClear} />}
      {!busy && !problem && <BankError text={error} />}
      {asking && (
        <LifecycleSheet visible onClose={leave()} testID="bank-document">
          <BankText size="header">{title}</BankText>
          <BankButton icon="form" label={t("chooseFile")} onPress={leave(onChoose)} />
          <BankButton icon="camera" label={t("takePhoto")} onPress={leave(onPhoto)} />
          <BankButton kind="plain" label={t("viewLabel")} onPress={leave(onView)} />
          {!!onRemove && <BankLink label={t("remove")} icon="close" onPress={leave(onRemove)} />}
        </LifecycleSheet>
      )}
    </BankCard>
  );
}

/** The picture itself for a photo, and an icon for anything else or while it can't be shown. */
export function DocumentTile({ doc, picture, load, failed = false }: { doc?: Doc | null; picture?: string; load?: () => Promise<string>; failed?: boolean }) {
  const { c } = useBankLook();
  const [fetched, setFetched] = useState("");
  const [broken, setBroken] = useState(false);
  const wants = !picture && !!doc && isImage(doc.mimeType);
  const get = useRef(load);
  useEffect(() => {
    get.current = load;
  });
  const fetches = wants && !!load;
  useEffect(() => {
    if (!fetches) return;
    let live = true;
    get.current?.().then((url) => live && setFetched(url)).catch(() => {}); // the icon stays
    return () => {
      live = false;
    };
  }, [fetches]);
  const uri = picture || (wants ? fetched : "");
  return (
    <View style={[styles.tile, { backgroundColor: failed ? c.maroonTint : c.plainTint }]}>
      {/* An ID card or a licence is private: the picture is never written to the phone's cache. */}
      {uri && !broken ? (
        <Image testID="document-picture" source={{ uri }} cachePolicy="memory" contentFit="cover" onError={() => setBroken(true)} style={styles.picture} accessible={false} />
      ) : (
        <LineIcon name={failed ? "warning" : "form"} color={failed ? c.maroonInk : c.text} />
      )}
      {!uri && !failed && doc?.mimeType === "application/pdf" && <BankText size="small" style={{ fontSize: 11, lineHeight: 14 }} maxFontSizeMultiplier={1}>PDF</BankText>}
    </View>
  );
}

const styles = StyleSheet.create({
  choice: { minHeight: 44, alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  field: { minHeight: 50, alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14 },
  tile: { width: 52, height: 64, borderRadius: 8, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  picture: { width: "100%", height: "100%" },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  pick: { flex: 1, paddingHorizontal: 8 },
  option: { minHeight: 54, alignItems: "center", gap: 12, paddingVertical: 8 },
  replace: { minHeight: 44, justifyContent: "center", paddingHorizontal: 2 },
});
