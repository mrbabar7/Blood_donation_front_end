// "How it works": a switch (I need blood / I want to donate) and three steps, each with a small UI
// preview. The steps highlight one by one while the screen is focused. All wording comes from the
// translation files (existing role-select / donor-registration / request-flow strings where they
// exist, a few new guest* keys otherwise), so it follows the chosen language.
import React, { useContext, useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Line, Path, Rect } from "react-native-svg";
import { F } from "../../theme/fonts";
import { useDesign } from "../../theme/redesign";
import { BUTTON_RADIUS } from "../../theme/tokens";
import { useLanguage } from "../../context/LanguageContext";
import { TranslationKey } from "../../i18n/translations";
import { ActiveCtx } from "./motion";

type Mode = "seeker" | "donor";
const TEAL = "#0A7A66";
const RED = "#D12B45";
const THUMB_EASE = Easing.bezier(0.2, 0.8, 0.2, 1);

// ---------------------------------------------------------------- switch
function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const [w, setW] = useState(0);
  const p = useSharedValue(mode === "donor" ? 1 : 0);
  useEffect(() => {
    p.value = withTiming(mode === "donor" ? 1 : 0, { duration: 350, easing: THUMB_EASE });
  }, [mode, p]);
  const half = Math.max(0, (w - 8) / 2);
  const thumb = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(p.value, [0, 1], ["#0B806B", RED]),
    transform: [{ translateX: (isRTL ? -1 : 1) * p.value * half }],
  }));
  const idle = d.dark ? d.muted : "#546966";
  const l1 = useAnimatedStyle(() => ({ color: interpolateColor(p.value, [0, 1], ["#FFFFFF", idle]) }));
  const l2 = useAnimatedStyle(() => ({ color: interpolateColor(p.value, [0, 1], [idle, "#FFFFFF"]) }));
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[styles.seg, { backgroundColor: d.surface, borderColor: d.dark ? d.border : "#E3EEEA", flexDirection: isRTL ? "row-reverse" : "row" }]}
    >
      {w > 0 ? <Animated.View style={[styles.thumb, { width: half }, isRTL ? { right: 4 } : { left: 4 }, thumb]} /> : null}
      <Pressable style={styles.segBtn} onPress={() => onChange("seeker")} accessibilityRole="button" accessibilityState={{ selected: mode === "seeker" }}>
        <Animated.Text numberOfLines={1} style={[styles.segText, l1]}>
          {t("needBlood")}
        </Animated.Text>
      </Pressable>
      <Pressable style={styles.segBtn} onPress={() => onChange("donor")} accessibilityRole="button" accessibilityState={{ selected: mode === "donor" }}>
        <Animated.Text numberOfLines={1} style={[styles.segText, l2]}>
          {t("wantToDonate")}
        </Animated.Text>
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------- preview building blocks
function MiniBox({ active, children, style, variant = "mini" }: { active: boolean; children: React.ReactNode; style?: any; variant?: "mini" | "note" | "band" }) {
  const d = useDesign();
  const a = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    a.value = withTiming(active ? 1 : 0, { duration: 300 });
  }, [active, a]);
  const base =
    variant === "note"
      ? { bg: d.infoBg, border: d.infoBorder }
      : variant === "band"
        ? { bg: d.okBg, border: d.okBorder }
        : { bg: d.dark ? d.canvasAlt : "#F8FCFB", border: d.dark ? d.border : "#E3EEEA" };
  const hi = d.dark ? d.surface : "#FFFFFF";
  const style2 = useAnimatedStyle(() => ({
    borderColor: interpolateColor(a.value, [0, 1], [base.border, TEAL]),
    backgroundColor: interpolateColor(a.value, [0, 1], [base.bg, hi]),
  }));
  return <Animated.View style={[styles.mini, variant === "mini" ? null : styles.miniTight, style, style2]}>{children}</Animated.View>;
}

function Avatar({ initials, bg }: { initials: string; bg: string }) {
  return (
    <View style={[styles.av, { backgroundColor: bg }]}>
      <Text style={styles.avText}>{initials}</Text>
    </View>
  );
}

function SmallBtn({ label, kind }: { label: string; kind: "primary" | "outline" | "ok" }) {
  const d = useDesign();
  const bg = kind === "primary" ? "#0B806B" : kind === "ok" ? d.okBg : d.surface;
  const border = kind === "ok" ? d.okBorder : kind === "outline" ? (d.dark ? d.border : "#D3DEDA") : "#0B806B";
  const color = kind === "primary" ? "#FFFFFF" : kind === "ok" ? d.okText : d.ink;
  return (
    <View style={[styles.sm, { backgroundColor: bg, borderColor: border }]}>
      {kind === "ok" ? (
        <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={d.okIcon} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M5 12.500l4.500 4.500L19 7.500" />
        </Svg>
      ) : null}
      <Text style={[styles.smText, { color }]}>{label}</Text>
    </View>
  );
}

function PersonLine({ name, meta, align }: { name: string; meta: string; align: "left" | "right" }) {
  const d = useDesign();
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={[styles.personName, { color: d.ink, textAlign: align }]}>
        {name}
      </Text>
      <Text numberOfLines={1} style={[styles.personMeta, { color: d.text2, textAlign: align }]}>
        <Text style={{ color: RED, fontFamily: F.sansXBold }}>B+</Text>
        {meta}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------- step previews
function Preview({ mode, index, active }: { mode: Mode; index: number; active: boolean }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? ("right" as const) : ("left" as const);
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const gap = isRTL ? { marginLeft: 9 } : { marginRight: 9 };

  if (mode === "seeker") {
    if (index === 0)
      return (
        <MiniBox active={active} style={{ flexDirection: rowDir }}>
          <View style={gap}>
            <Avatar initials="AR" bg="#D6DEFB" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[styles.personName, { color: d.ink, textAlign: align }]}>
              Ahmed Raza
            </Text>
            <Text numberOfLines={1} style={[styles.personMeta, { color: d.text2, textAlign: align }]}>
              <Text style={{ color: RED, fontFamily: F.sansXBold }}>B+</Text>
              {" · 0.8 km"}
            </Text>
            <Text numberOfLines={1} style={[styles.statusLine, { color: d.okIcon, textAlign: align }]}>
              {"● " + t("availableLabel")}
            </Text>
          </View>
          <SmallBtn label={t("lc2Send")} kind="primary" />
        </MiniBox>
      );
    if (index === 1)
      return (
        <MiniBox active={active} style={{ flexDirection: rowDir }}>
          <View style={gap}>
            <Avatar initials="FN" bg="#FBD5D9" />
          </View>
          <PersonLine name="Farah Noor" meta={" · 1.6 km · " + t("shRequestSent")} align={align} />
          <SmallBtn label={t("lc2StagePending")} kind="ok" />
        </MiniBox>
      );
    return (
      <MiniBox active={active} variant="note" style={{ flexDirection: rowDir, alignItems: "flex-start" }}>
        <View style={[{ marginTop: 1 }, gap]}>
          <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="#4A57C9" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Rect x="5" y="10.500" width="14" height="10" rx="2.500" />
            <Path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" />
          </Svg>
        </View>
        <Text style={[styles.noteText, { color: d.infoText, textAlign: align }]}>{t("roleContactNote")}</Text>
      </MiniBox>
    );
  }

  if (index === 0)
    return (
      <MiniBox active={active} style={{ flexDirection: "column", alignItems: "stretch" }}>
        <Text style={[styles.personName, { color: d.ink, textAlign: align }]}>{t("regUnder2Min")}</Text>
        <View style={[styles.bar, { backgroundColor: d.track }]}>
          <View style={[styles.barFill, { width: "50%", backgroundColor: TEAL }, isRTL ? { alignSelf: "flex-end" } : null]} />
        </View>
      </MiniBox>
    );
  if (index === 1)
    return (
      <MiniBox active={active} variant="band" style={{ flexDirection: rowDir, alignItems: "center" }}>
        <View style={gap}>
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={d.okIcon} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M12 3l7 2.700v5.600c0 4.400-3 7.600-7 9.700-4-2.100-7-5.300-7-9.700V5.700z" />
            <Path d="M8.800 12l2.300 2.300 4.200-4.600" />
          </Svg>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.bandTitle, { color: d.okText, textAlign: align }]}>{t("eligibleToDonate")}</Text>
          <Text style={[styles.bandSub, { color: d.okText, textAlign: align }]}>{t("regAgeHint")}</Text>
        </View>
      </MiniBox>
    );
  return (
    <MiniBox active={active} style={{ flexDirection: "column", alignItems: "stretch" }}>
      <View style={{ flexDirection: rowDir, alignItems: "center", marginBottom: 8 }}>
        <View style={gap}>
          <Avatar initials="BS" bg="#C9EBDD" />
        </View>
        <PersonLine name="Bilal Shah" meta={" · " + t("guestNeedsYourType")} align={align} />
      </View>
      <View style={{ flexDirection: rowDir }}>
        <View style={[{ flex: 1 }, isRTL ? { marginLeft: 8 } : { marginRight: 8 }]}>
          <SmallBtn label={t("declineLabel")} kind="outline" />
        </View>
        <View style={{ flex: 1 }}>
          <SmallBtn label={t("acceptLabel")} kind="primary" />
        </View>
      </View>
    </MiniBox>
  );
}

// ---------------------------------------------------------------- one step
function Step({ mode, index, title, desc, active, last }: { mode: Mode; index: number; title: string; desc: string; active: boolean; last: boolean }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const accent = mode === "donor" ? RED : TEAL;
  const a = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    a.value = withTiming(active ? 1 : 0, { duration: 300 });
  }, [active, a]);
  const num = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(a.value, [0, 1], [1, 1.14]) }] }));
  const halo = useAnimatedStyle(() => ({ opacity: a.value }));
  const align = isRTL ? ("right" as const) : ("left" as const);
  return (
    <Animated.View
      entering={FadeInDown.duration(450).delay(index * 80)}
      style={[styles.step, { flexDirection: isRTL ? "row-reverse" : "row", paddingBottom: last ? 6 : 16 }]}
    >
      <View style={[styles.numCol, isRTL ? { marginLeft: 12 } : { marginRight: 12 }]}>
        <View style={styles.numWrap}>
          <Animated.View style={[styles.halo, { backgroundColor: accent + "29" }, halo]} />
          <Animated.View
            style={[
              styles.num,
              { backgroundColor: accent },
              Platform.OS === "ios" ? { shadowColor: accent, shadowOpacity: 0.3, shadowRadius: 5, shadowOffset: { width: 0, height: 3 } } : null,
              num,
            ]}
          >
            <Text style={styles.numText}>{index + 1}</Text>
          </Animated.View>
        </View>
        {!last ? (
          <View style={styles.connector}>
            <Svg width="100%" height="100%">
              <Line x1={1} y1={0} x2={1} y2="100%" stroke={d.dark ? d.border : "#BFE3D9"} strokeWidth={2} strokeDasharray="4 4" />
            </Svg>
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.stepTitle, { color: d.ink, textAlign: align }]}>{title}</Text>
        <Text style={[styles.stepDesc, { color: d.text2, textAlign: align }]}>{desc}</Text>
        <Preview mode={mode} index={index} active={active} />
      </View>
    </Animated.View>
  );
}

// ---------------------------------------------------------------- section
const STEP_KEYS: Record<Mode, { title: TranslationKey; desc: TranslationKey }[]> = {
  seeker: [
    { title: "guestStep1Title", desc: "guestStep1Desc" },
    { title: "guestStep2Title", desc: "guestStep2Desc" },
    { title: "guestStep3Title", desc: "guestStep3Desc" },
  ],
  donor: [
    { title: "guestDStep1Title", desc: "guestDStep1Desc" },
    { title: "guestDStep2Title", desc: "guestDStep2Desc" },
    { title: "guestDStep3Title", desc: "guestDStep3Desc" },
  ],
};

export default function HowItWorks() {
  const d = useDesign();
  const { t } = useLanguage();
  const focused = useContext(ActiveCtx);
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<Mode>("seeker");
  const [act, setAct] = useState(0);

  // highlight the steps one by one (paused while the screen is not focused / reduce motion is on)
  useEffect(() => {
    setAct(0);
    if (!focused || reduce) return;
    const id = setInterval(() => setAct((n) => (n + 1) % 3), 2300);
    return () => clearInterval(id);
  }, [mode, focused, reduce]);

  return (
    <View>
      <ModeSwitch mode={mode} onChange={setMode} />
      <View
        style={[
          styles.steps,
          { backgroundColor: d.surface, borderColor: d.dark ? d.border : "#E3EEEA" },
          Platform.OS === "ios" ? { shadowColor: "#0A3C32", shadowOpacity: d.dark ? 0.4 : 0.08, shadowRadius: 11, shadowOffset: { width: 0, height: 8 } } : { elevation: 2, shadowColor: "#0A3C32" },
        ]}
      >
        {STEP_KEYS[mode].map((k, i) => {
          let desc = t(k.desc);
          if (mode === "donor" && i === 1) desc = desc + " " + t("regAgeHint");
          return <Step key={mode + i} mode={mode} index={i} title={t(k.title)} desc={desc} active={act === i} last={i === 2} />;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { borderWidth: 1, borderRadius: BUTTON_RADIUS, padding: 4, marginBottom: 14, position: "relative" },
  thumb: { position: "absolute", top: 4, bottom: 4, borderRadius: BUTTON_RADIUS },
  segBtn: { flex: 1, height: 40, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  segText: { fontFamily: F.sansXBold, fontSize: 13, includeFontPadding: false },
  steps: { borderWidth: 1, borderRadius: 26, paddingTop: 16, paddingHorizontal: 14, paddingBottom: 6 },
  step: {},
  numCol: { width: 30, alignItems: "center" },
  numWrap: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  halo: { position: "absolute", width: 42, height: 42, borderRadius: 21 },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  numText: { fontFamily: F.sansXBold, fontSize: 13, color: "#fff", includeFontPadding: false },
  connector: { position: "absolute", top: 32, bottom: 2, left: 14, width: 2 },
  stepTitle: { fontFamily: F.sansXBold, fontSize: 14, marginBottom: 2 },
  stepDesc: { fontFamily: F.sans, fontSize: 12, lineHeight: 17.5, marginBottom: 8 },
  mini: { borderWidth: 1, borderRadius: 16, paddingVertical: 9, paddingHorizontal: 10, alignItems: "center" },
  miniTight: { borderRadius: 14, paddingVertical: 8 },
  av: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  avText: { fontFamily: F.sansBold, fontSize: 11.5, color: "#122C28", includeFontPadding: false },
  personName: { fontFamily: F.sansBold, fontSize: 12, lineHeight: 15 },
  personMeta: { fontFamily: F.sansMed, fontSize: 11, lineHeight: 14 },
  statusLine: { fontFamily: F.sansSemi, fontSize: 11, lineHeight: 14 },
  sm: { height: 30, paddingHorizontal: 13, borderRadius: 11, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  smText: { fontFamily: F.sansBold, fontSize: 11.5, includeFontPadding: false, marginHorizontal: 3 },
  noteText: { flex: 1, fontFamily: F.sansSemi, fontSize: 11, lineHeight: 15 },
  bar: { height: 7, borderRadius: 4, overflow: "hidden", marginTop: 5 },
  barFill: { height: "100%", borderRadius: 4 },
  bandTitle: { fontFamily: F.sansXBold, fontSize: 12 },
  bandSub: { fontFamily: F.sansMed, fontSize: 10.5 },
});
