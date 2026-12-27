// Pieces shared by the blood request pages, for staff and for the person who asks.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Card, SmallButton } from "../components/DesignKit";
import Icon from "../components/Icon";
import Skeleton from "../components/Skeleton";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import type { BloodRequestStep, RequestBag } from "../api/bloodRequests";
import { NOT_SURE, REQUEST_STEP_KEY, timeLeft } from "./bloodRequests";
import { DISCARD_REASON_KEY, expiryView } from "./bloodStock";
import { useStockText } from "./BloodStockParts";
import { useOptionNames } from "./BloodBankFields";
import { formatWhen } from "./wizard";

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

/** "2 bags · Red cells", with "Not sure" when the person left it to the bank. */
export function useBloodText() {
  const { t } = useStockText();
  const names = useOptionNames();
  const component = (key: string) => (key === NOT_SURE ? t("brNotSure") : names.component(key));
  return { component, bags: (n: number) => t(n === 1 ? "brOneBag" : "brBags", { n }), what: (r: { units: number; component: string; heldComponent?: string }) => `${t(r.units === 1 ? "brOneBag" : "brBags", { n: r.units })} · ${component(r.heldComponent || r.component)}` };
}

export function TimeLeft({ until, prefix }: { until: string | null; prefix?: string }) {
  const d = useDesign();
  const { t, align } = useStockText();
  const left = timeLeft(until);
  if (!left) return null;
  return (
    <Text style={[styles.meta, { color: left.soon ? d.red : d.text2, textAlign: align }]}>
      {prefix ? `${prefix} ` : ""}
      {t(left.key, { n: left.n })}
    </Text>
  );
}

/** The blood group as on a bag's label. */
export function GroupLabel({ group, big }: { group: string; big?: boolean }) {
  const d = useDesign();
  return (
    <View style={[styles.group, big && styles.groupBig, { backgroundColor: d.garnet }]}>
      <Text style={[big ? styles.groupTextBig : styles.groupText]}>{group}</Text>
    </View>
  );
}

export function LoadCard({ state, gone, failed, onRetry }: { state: "loading" | "failed" | "gone"; gone: string; failed?: string; onRetry: () => void }) {
  const d = useDesign();
  const { t, align, start } = useStockText();
  return (
    <Card style={styles.card}>
      {state === "loading" ? (
        <>
          <Skeleton width="50%" height={18} style={{ marginBottom: 10 }} />
          <Skeleton width="90%" height={60} />
        </>
      ) : (
        <>
          <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{state === "gone" ? gone : failed ?? t("brCouldntLoad")}</Text>
          {state === "failed" && <SmallButton label={t("tryAgain")} onPress={onRetry} style={{ marginTop: 12, alignSelf: start }} />}
        </>
      )}
    </Card>
  );
}

export function Fact({ label, value, tone }: { label: string; value?: string | null; tone?: string }) {
  const d = useDesign();
  const { align, row } = useStockText();
  if (!value) return null;
  return (
    <View style={[styles.fact, { flexDirection: row }]}>
      <Text style={[styles.meta, { color: d.text2, marginTop: 0, flex: 1, textAlign: align }]}>{label}</Text>
      <Text style={[styles.factValue, { color: tone ?? d.ink, flex: 1.6, textAlign: align }]}>{value}</Text>
    </View>
  );
}

export function CheckRow({ on, label, detail, onPress, disabled }: { on: boolean; label: string; detail?: string; onPress: () => void; disabled?: boolean }) {
  const d = useDesign();
  const { align, row } = useStockText();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled: !!disabled }}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      style={[styles.check, { flexDirection: row, opacity: disabled ? 0.45 : 1 }]}
    >
      <View style={[styles.box, { borderColor: on ? d.garnetInk : d.muted, backgroundColor: on ? d.garnet : "transparent" }]}>{on && <Icon symbol="check" size={14} color="#FFFFFF" />}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{label}</Text>
        {!!detail && <Text style={[styles.meta, { color: d.text2, marginTop: 0, textAlign: align }]}>{detail}</Text>}
      </View>
    </Pressable>
  );
}

const SHOWN = 8;
/** Bags to tick. `max` stops choosing more than were asked for. */
export function BagPicker({ bags, chosen, onChange, max = Infinity, more }: { bags: RequestBag[]; chosen: string[]; onChange: (ids: string[]) => void; max?: number; more?: boolean }) {
  const d = useDesign();
  const { t, align, start } = useStockText();
  const { component } = useBloodText();
  const [all, setAll] = useState(false);
  // A chosen bag never hides behind "Show all".
  const shown = all ? bags : bags.filter((b, i) => i < SHOWN || chosen.includes(b.id));
  return (
    <View>
      {shown.map((b) => {
        const on = chosen.includes(b.id);
        const exp = expiryView(b.expiresAt);
        return (
          <CheckRow
            key={b.id}
            on={on}
            disabled={!on && chosen.length >= max}
            label={bagName(b, t)}
            detail={[component(b.component), b.reference, t(exp.key, { n: exp.n })].filter(Boolean).join(" · ")}
            onPress={() => onChange(on ? chosen.filter((x) => x !== b.id) : [...chosen, b.id])}
          />
        );
      })}
      {shown.length < bags.length && <SmallButton label={t("brShowAllBags", { n: bags.length })} height={36} onPress={() => setAll(true)} style={{ alignSelf: start, marginTop: 6 }} />}
      {all && more && <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("brMoreBags")}</Text>}
    </View>
  );
}
export const bagName = (b: RequestBag, t: (key: string, vars?: Record<string, string | number>) => string) => b.bagNumber || t("bagNumberShort", { n: b.number });

/** What happened, newest first. Staff also see who did it and what they wrote. */
export function Steps({ steps, staff }: { steps: BloodRequestStep[]; staff?: boolean }) {
  const d = useDesign();
  const { t, align } = useStockText();
  return (
    <>
      {[...steps].reverse().map((s, i) => (
        <View key={`${s.at}-${s.type}-${i}`} style={{ paddingVertical: 6 }}>
          <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{t(REQUEST_STEP_KEY[s.type] ?? "actOther")}</Text>
          <Text style={[styles.meta, { color: d.text2, marginTop: 0, textAlign: align }]}>
            {[formatWhen(s.at), staff && s.by === "staff" ? s.byName || t("someone") : "", staff && s.type !== "declined" && s.type !== "not_answered" && s.type !== "bank_closed" ? freeText(s.reason, t) : "", staff ? s.note : ""].filter(Boolean).join(" · ")}
          </Text>
        </View>
      ))}
    </>
  );
}
// Reasons are either words staff typed or one of the reasons for taking a bag out.
const freeText = (reason: string | undefined, t: (key: string) => string) => (reason ? (DISCARD_REASON_KEY[reason] ? t(DISCARD_REASON_KEY[reason]) : reason) : "");

const styles = StyleSheet.create({
  card: { marginBottom: 12, padding: 18 },
  title: { ...textStyle("h4") },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  group: { minWidth: 48, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  groupBig: { minWidth: 72, height: 60, borderRadius: 16 },
  groupText: { ...textStyle("label", "bold"), color: "#FFFFFF" },
  groupTextBig: { ...textStyle("h3"), color: "#FFFFFF" },
  fact: { gap: 10, paddingVertical: 5, alignItems: "flex-start" },
  factValue: { ...textStyle("body", "semibold") },
  check: { alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 6 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
