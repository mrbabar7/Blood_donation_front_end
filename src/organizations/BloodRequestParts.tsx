// Pieces shared by the blood request pages, for staff and for the person who asks.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import Skeleton from "../components/Skeleton";
import { useLanguage } from "../context/LanguageContext";
import { F } from "../theme/fonts";
import { dayMonth, lang } from "../utils/lifecycleTime";
import type { BloodRequestStep, RequestBag } from "../api/bloodRequests";
import { BankButton, BankCard, BankText, LineIcon, useBankLook, whole } from "./BankKit";
import { useMoment } from "./BankParts";
import { NOT_SURE, REQUEST_STEP_KEY, dayAndTime, leftText, timeLeft } from "./bloodRequests";
import { DISCARD_REASON_KEY, expiryView } from "./bloodStock";
import { useStockText } from "./BloodStockParts";
import { pktToday } from "./workspace";
import { useOptionNames } from "./BloodBankFields";

const REFRESH_MS = 30000;

/** Loads when the page opens and again every half minute while it is on screen. */
export function useLive(load: () => Promise<void> | void) {
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(() => latest.current(), REFRESH_MS);
      return () => clearInterval(timer);
    }, [load]),
  );
}

export const callNumber = (phone: string) => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`).catch(() => {});
export function openMap({ location, address }: { location: { latitude: number | null; longitude: number | null } | null; address: string }) {
  const at = location && location.latitude != null && location.longitude != null ? `${location.latitude},${location.longitude}` : encodeURIComponent(address);
  const web = `https://www.google.com/maps/search/?api=1&query=${at}`;
  Linking.openURL(Platform.OS === "ios" ? `maps:0,0?q=${at}` : `geo:0,0?q=${at}`).catch(() => Linking.openURL(web).catch(() => {}));
}

/** "2 units · Red cells", with "Not sure" when the person left it to the bank. */
export function useBloodText() {
  const { t } = useStockText();
  const names = useOptionNames();
  const component = (key: string) => (key === NOT_SURE ? t("brNotSure") : names.component(key));
  return { component, bags: (n: number) => t(n === 1 ? "brOneBag" : "brBags", { n }), what: (r: { units: number; component: string; heldComponent?: string }) => `${t(r.units === 1 ? "brOneBag" : "brBags", { n: r.units })} · ${component(r.heldComponent || r.component)}` };
}

/** "Batch RC-118, received 2 Dec" */
export function useBatchText() {
  const { t } = useStockText();
  const { language } = useLanguage();
  return (b: { reference: string; receivedAt: string }) => {
    const day = dayAndTime(b.receivedAt)?.day ?? "";
    const date = day === pktToday() ? t("todayInText") : dayMonth(day, lang(language));
    return b.reference ? t("batchReceived", { batch: whole(b.reference), date }) : t("receivedOn", { date });
  };
}

/** "18 min left to answer", in maroon while it is short. `textKey` says for what. */
export function TimeLeft({ until, textKey }: { until: string | null; textKey: string }) {
  const { c } = useBankLook();
  const { t } = useStockText();
  const at = timeLeft(until);
  const left = leftText(until, t);
  if (!at || !left) return null;
  return <BankText size="small" color={at.soon ? c.maroonInk : c.text} style={at.soon && { fontFamily: F.sansSemi }}>{left.over ? left.text : t(textKey, { left: left.text })}</BankText>;
}

export function LoadCard({ state, gone, failed, onRetry }: { state: "loading" | "failed" | "gone"; gone: string; failed?: string; onRetry: () => void }) {
  const { t } = useStockText();
  return (
    <BankCard>
      {state === "loading" ? (
        <>
          <Skeleton width="50%" height={18} />
          <Skeleton width="90%" height={60} />
        </>
      ) : (
        <>
          <BankText size="card">{state === "gone" ? gone : failed ?? t("brCouldntLoad")}</BankText>
          {state === "failed" && <BankButton label={t("tryAgain")} onPress={onRetry} />}
        </>
      )}
    </BankCard>
  );
}

export function Fact({ label, value, tone }: { label: string; value?: string | null; tone?: string }) {
  const { c, row } = useBankLook();
  if (!value) return null;
  return (
    <View style={{ flexDirection: row, gap: 12 }}>
      <BankText style={{ flex: 1 }}>{label}</BankText>
      <BankText size="place" color={tone ?? c.ink} style={{ flex: 1.6, fontSize: 14 }}>{value}</BankText>
    </View>
  );
}

export const CheckBox = ({ on }: { on: boolean }) => {
  const { c } = useBankLook();
  return <View style={[styles.box, { borderColor: on ? c.maroonInk : c.field, backgroundColor: on ? c.maroon : c.surface }]}>{on && <LineIcon name="check" size={16} color="#FFFFFF" weight={2.6} />}</View>;
};

export function CheckRow({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { row } = useBankLook();
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} style={[styles.check, { flexDirection: row }]}>
      <CheckBox on={on} />
      <BankText size="place" style={{ flex: 1 }}>{label}</BankText>
    </Pressable>
  );
}

/** "Unit RC-118-04" */
export const useBagName = () => {
  const { t } = useStockText();
  return (b: RequestBag) => t("brUnitName", { n: b.bagNumber || b.number });
};

/** One bag: its number, batch and expiry. With `onPress` it can be chosen. */
export function BagCard({ bag, what, on, onPress, end }: { bag: RequestBag; what?: string; on?: boolean; onPress?: () => void; end?: React.ReactNode }) {
  const { c, row } = useBankLook();
  const { t } = useStockText();
  const { language } = useLanguage();
  const name = useBagName()(bag);
  const at = dayAndTime(bag.expiresAt);
  const date = at ? dayMonth(at.day, lang(language)) : "";
  const detail = what ? t("brExpiresOf", { what, date }) : bag.reference ? t("brBatchExpires", { batch: bag.reference, date }) : t("brExpires", { date });
  const face = (
    <>
      {!!onPress && <CheckBox on={!!on} />}
      <View style={{ flex: 1 }}>
        <BankText size="strong">{name}</BankText>
        <BankText size="small" color={expiryView(bag.expiresAt).urgent ? c.maroonInk : c.text}>{detail}</BankText>
      </View>
    </>
  );
  return (
    <View style={[styles.bag, { flexDirection: row, backgroundColor: c.surface, borderColor: on ? c.maroonInk : c.line }]}>
      {onPress ? (
        <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: !!on }} accessibilityLabel={`${name}, ${detail}`} style={({ pressed }) => [styles.face, { flexDirection: row, opacity: pressed ? 0.7 : 1 }]}>
          {face}
        </Pressable>
      ) : (
        <View style={[styles.face, { flexDirection: row }]}>{face}</View>
      )}
      {end}
    </View>
  );
}

const SHOWN = 8;
/** Bags to tick. With `max` already chosen, another one takes the place of the last; `onReport` tells of a bad one. */
export function BagPicker({ bags, chosen, onChange, max = Infinity, more, what, onReport }: { bags: RequestBag[]; chosen: string[]; onChange: (ids: string[]) => void; max?: number; more?: boolean; what?: (b: RequestBag) => string | undefined; onReport?: (b: RequestBag) => void }) {
  const { c } = useBankLook();
  const { t } = useStockText();
  const name = useBagName();
  const [all, setAll] = useState(false);
  // A chosen bag never hides behind "Show all".
  const shown = all ? bags : bags.filter((b, i) => i < SHOWN || chosen.includes(b.id));
  return (
    <>
      {shown.map((b) => {
        const on = chosen.includes(b.id);
        return (
          <BagCard
            key={b.id}
            bag={b}
            what={what?.(b)}
            on={on}
            onPress={() => onChange(on ? chosen.filter((x) => x !== b.id) : [...chosen.slice(0, max - 1), b.id])}
            end={
              onReport ? (
                <Pressable onPress={() => onReport(b)} accessibilityRole="button" accessibilityLabel={t("brReportBag", { bag: name(b) })} hitSlop={12} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                  <BankText size="link" color={c.maroonInk}>{t("brReport")}</BankText>
                </Pressable>
              ) : (
                <BankText size="link" color={on ? c.maroonInk : c.muted}>{on ? t("brSelected") : max < Infinity ? t("brFree") : ""}</BankText>
              )
            }
          />
        );
      })}
      {shown.length < bags.length && <BankButton label={t("brShowAllBags", { n: bags.length })} onPress={() => setAll(true)} />}
      {all && more && <BankText size="small">{t("brMoreBags")}</BankText>}
    </>
  );
}

/** What happened, newest first, with who did it and what they wrote. */
export function Steps({ steps }: { steps: BloodRequestStep[] }) {
  const { c } = useBankLook();
  const { t } = useStockText();
  const moment = useMoment();
  return (
    <>
      {[...steps].reverse().map((s, i) => (
        <View key={`${s.at}-${s.type}-${i}`} style={{ gap: 1 }}>
          <BankText size="place">{t(REQUEST_STEP_KEY[s.type] ?? "actOther")}</BankText>
          <BankText size="small" color={c.muted}>
            {[moment(s.at), s.by === "staff" ? s.byName || t("someone") : "", ["declined", "not_answered", "bank_closed"].includes(s.type) ? "" : freeText(s.reason, t), s.note].filter(Boolean).join(" · ")}
          </BankText>
        </View>
      ))}
    </>
  );
}
// Reasons are either words staff typed or one of the reasons for taking a bag out.
const freeText = (reason: string | undefined, t: (key: string) => string) => (reason ? (DISCARD_REASON_KEY[reason] ? t(DISCARD_REASON_KEY[reason]) : reason) : "");

const styles = StyleSheet.create({
  check: { alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 6 },
  box: { width: 26, height: 26, borderRadius: 7, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  bag: { alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  face: { flex: 1, alignItems: "center", gap: 12, minHeight: 66, paddingVertical: 10 },
});
