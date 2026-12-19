import React, { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import Animated, {
  Easing,
  SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { APP_NAME, APP_POWERED_BY } from "../constants/brand";
import { F } from "../theme/fonts";
import { useLanguage } from "../context/LanguageContext";

// Launch animation, shown every time the app starts ("Every Type"):
//
//   1. the eight blood types pop in around a ring and light up the real donation paths between
//      them (who can give to whom: O- to everyone, AB+ receives from everyone, ...), with
//      small pulses travelling along each path
//   2. the ring collapses and the nodes melt into the app logo, the ring turns into eight
//      coloured segments around it, and the logo beats twice
//   3. the app name writes in letter by letter, then the tagline and the "powered by" line fade up
//
// Everything is drawn natively with react-native-svg and driven by ONE Reanimated shared value
// (time), so it runs on the UI thread and stays smooth while the app boots behind it. The
// background is the app's soft mint (same as the native launch splash); the eight blood-type
// colours are the animation's own. Purely visual: it owns no routing (app/index.tsx still decides
// where the app goes next).
//
// Honours the OS "reduce motion" setting: the final frame is shown immediately.

// Time factor. The animation was designed to last 5.6 s; 1.6 plays the identical sequence in 3.5 s
// so the user is in the app sooner. Lower it to slow the animation down, raise it to speed it up.
export const SPLASH_SPEED = 1.6;
const TOT = 5.6; // original design timeline in seconds
const CONNECTIVITY_END = 3.7;

// Keep the original animation timing, but mount the two scenes separately.
export const BLOOD_GROUPS_DURATION_MS = Math.round((CONNECTIVITY_END * 1000) / SPLASH_SPEED);
export const BRANDING_DURATION_MS = Math.round(((TOT - CONNECTIVITY_END) * 1000) / SPLASH_SPEED);
export const SPLASH_DURATION_MS = BLOOD_GROUPS_DURATION_MS + BRANDING_DURATION_MS;

// Background: soft mint, a vertical gradient with a white glow behind the centre. BG_MID is the
// native launch-splash colour (app.json) so the hand-over has no visible seam.
export const SPLASH_BG = "#E4F6F2";
const BG_TOP = "#D3F3EC";
const BG_MID = SPLASH_BG;
const BG_BOTTOM = "#F1FAF7";
const INK = "#0B3D34"; // app name
const SOFT = "#4F7A70"; // tagline + footer
const LOGO_SRC = require("../../assets/images/splash-logo.png");
const LOGO_H = 84; // logo height in design space
const LOGO_W = (LOGO_H * 185) / 256; // splash-logo.png is 185 x 256

// ----- geometry & data (design space is 360 x 720) -----
const W = 360;
const H = 720;
const CX = 180;
const CY = 330;
const TY = ["O−", "O+", "A−", "A+", "B−", "B+", "AB−", "AB+"];
const DC = ["#c4122f", "#e5384f", "#d98200", "#f0a500", "#1b86bd", "#2fa6e0", "#7a45d1", "#9a73ee"];
const ABO = [0, 0, 1, 1, 2, 2, 3, 3];
const RH = [0, 1, 0, 1, 0, 1, 0, 1];
const DONORS = [0, 1, 2, 3, 4, 5, 6, 7];

// Compatible pairs (donor d can give to recipient r), grouped by donor so each donor is drawn as
// a single path. `EK[d][j]` is the pair's global index (used to de-phase the travelling pulses).
const ER: number[][] = [[], [], [], [], [], [], [], []];
const EK: number[][] = [[], [], [], [], [], [], [], []];
(() => {
  let k = 0;
  for (let d = 0; d < 8; d++)
    for (let r = 0; r < 8; r++)
      if (d !== r && (ABO[d] === 0 || ABO[d] === ABO[r] || ABO[r] === 3) && (RH[d] === 0 || RH[r] === 1)) {
        ER[d].push(r);
        EK[d].push(k++);
      }
})();

// ----- worklet maths (run on the UI thread) -----
const cl = (x: number, a: number, b: number) => {
  "worklet";
  return Math.min(b, Math.max(a, x));
};
const lp = (a: number, b: number, t: number) => {
  "worklet";
  return a + (b - a) * t;
};
const eo = (x: number) => {
  "worklet";
  return 1 - Math.pow(1 - x, 3);
};
const eio = (x: number) => {
  "worklet";
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const eob = (x: number) => {
  "worklet";
  const c = 2.2;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};
const P = (t: number, a: number, b: number) => {
  "worklet";
  return cl((t - a) / (b - a), 0, 1);
};
const bump = (t: number, d: number) => {
  "worklet";
  return t > 0 && t < d ? Math.sin((t / d) * Math.PI) : 0;
};
// How far the ring has collapsed (0 = full ring, 1 = collapsed), its radius and rotation.
const morph = (t: number) => {
  "worklet";
  const m = eio(P(t, 2.9, 3.7));
  return { m, R: lp(125, 58, m), rot: (1 - m) * 0.9 };
};
const nodeAt = (i: number, R: number, rot: number) => {
  "worklet";
  const a = -Math.PI / 2 + (i * Math.PI) / 4 + rot;
  return { x: CX + Math.cos(a) * R, y: CY + Math.sin(a) * R, a };
};
const f1 = (n: number) => {
  "worklet";
  return n.toFixed(1);
};

// One donor's paths as a single SVG path (each partially drawn while it "grows").
const edgesPath = (d: number, t: number) => {
  "worklet";
  const { R, rot } = morph(t);
  const a = nodeAt(d, R, rot);
  let out = "";
  for (let j = 0; j < ER[d].length; j++) {
    const r = ER[d][j];
    const pr = cl((t - (1 + d * 0.11 + r * 0.01)) / 0.55, 0, 1);
    if (pr <= 0) continue;
    const b = nodeAt(r, R, rot);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const cx = CX + (mx - CX) * 0.12;
    const cy = CY + (my - CY) * 0.12;
    const u = pr;
    const ex = (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * cx + u * u * b.x;
    const ey = (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * cy + u * u * b.y;
    out += "M" + f1(a.x) + " " + f1(a.y) + "Q" + f1(a.x + (cx - a.x) * u) + " " + f1(a.y + (cy - a.y) * u) + " " + f1(ex) + " " + f1(ey);
  }
  return out || "M0 0";
};

// The pulses travelling along a donor's finished paths (two per path), as small filled circles.
const pulsesPath = (d: number, t: number) => {
  "worklet";
  const { R, rot } = morph(t);
  const a = nodeAt(d, R, rot);
  let out = "";
  for (let j = 0; j < ER[d].length; j++) {
    const r = ER[d][j];
    const pr = cl((t - (1 + d * 0.11 + r * 0.01)) / 0.55, 0, 1);
    if (pr < 1) continue;
    const b = nodeAt(r, R, rot);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const cx = CX + (mx - CX) * 0.12;
    const cy = CY + (my - CY) * 0.12;
    for (let q = 0; q < 2; q++) {
      const u = (t * 0.45 + EK[d][j] * 0.37 + q * 0.5) % 1;
      const x = (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * cx + u * u * b.x;
      const y = (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * cy + u * u * b.y;
      out += "M" + f1(x - 2.2) + " " + f1(y) + "a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0";
    }
  }
  return out || "M0 0";
};

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// ----- pieces -----
function DonorPaths({ d, t }: { d: number; t: SharedValue<number> }) {
  const line = useAnimatedProps(() => {
    const tv = t.value;
    const al = 1 - Math.min(1, morph(tv).m * 1.6);
    return { d: edgesPath(d, tv), strokeOpacity: 0.6 * al };
  });
  const dots = useAnimatedProps(() => {
    const tv = t.value;
    const al = 1 - Math.min(1, morph(tv).m * 1.6);
    return { d: pulsesPath(d, tv), fillOpacity: 0.9 * al };
  });
  return (
    <>
      <AnimatedPath animatedProps={line} d="M0 0" stroke={DC[d]} strokeWidth={d === 0 ? 1.8 : 1.3} fill="none" strokeLinecap="round" />
      <AnimatedPath animatedProps={dots} d="M0 0" fill={DC[d]} />
    </>
  );
}

// A blood-type node: soft glow + body that pops in, then melts away; its ring segment grows in.
function NodeShapes({ i, t }: { i: number; t: SharedValue<number> }) {
  const glow = useAnimatedProps(() => {
    const tv = t.value;
    const { m, R, rot } = morph(tv);
    const p = nodeAt(i, R, rot);
    const pop = eob(P(tv, 0.2 + i * 0.1, 0.65 + i * 0.1));
    const nr = Math.max(0, lp(17, 7, m) * pop);
    return { cx: p.x, cy: p.y, r: nr * 1.9, opacity: (1 - m) * 0.25 * cl(pop, 0, 1) };
  });
  const body = useAnimatedProps(() => {
    const tv = t.value;
    const { m, R, rot } = morph(tv);
    const p = nodeAt(i, R, rot);
    const pop = eob(P(tv, 0.2 + i * 0.1, 0.65 + i * 0.1));
    return { cx: p.x, cy: p.y, r: Math.max(0, lp(17, 7, m) * pop), opacity: 1 - m };
  });
  const arc = useAnimatedProps(() => {
    const tv = t.value;
    const { m, R, rot } = morph(tv);
    if (m <= 0) return { d: "M0 0", strokeOpacity: 0, strokeWidth: 0 };
    const a = nodeAt(i, R, rot).a;
    const x0 = CX + Math.cos(a - 0.33) * R;
    const y0 = CY + Math.sin(a - 0.33) * R;
    const x1 = CX + Math.cos(a + 0.33) * R;
    const y1 = CY + Math.sin(a + 0.33) * R;
    return {
      d: "M" + f1(x0) + " " + f1(y0) + "A" + f1(R) + " " + f1(R) + " 0 0 1 " + f1(x1) + " " + f1(y1),
      strokeOpacity: Math.pow(m, 0.8),
      strokeWidth: lp(2, 14, m),
    };
  });
  return (
    <>
      <AnimatedPath animatedProps={arc} d="M0 0" stroke={DC[i]} fill="none" strokeOpacity={0} />
      <AnimatedCircle animatedProps={glow} cx={CX} cy={CY} r={0} fill={DC[i]} opacity={0} />
      <AnimatedCircle animatedProps={body} cx={CX} cy={CY} r={0} fill={DC[i]} opacity={0} />
    </>
  );
}

// "O+", "A-"... printed on the node while it is still a node.
function NodeLabel({ i, t, s }: { i: number; t: SharedValue<number>; s: number }) {
  const style = useAnimatedStyle(() => {
    const tv = t.value;
    const { m, R, rot } = morph(tv);
    const p = nodeAt(i, R, rot);
    const pop = eob(P(tv, 0.2 + i * 0.1, 0.65 + i * 0.1));
    return {
      opacity: Math.max(0, 1 - m * 2) * cl(pop, 0, 1),
      transform: [{ translateX: (p.x - 16) * s }, { translateY: (p.y - 8) * s }],
    };
  });
  return (
    <Animated.Text allowFontScaling={false} style={[styles.nodeLabel, { width: 32 * s, fontSize: 11 * s, lineHeight: 16 * s }, style]}>
      {TY[i]}
    </Animated.Text>
  );
}

// The app logo the nodes melt into (pops in with a soft red glow, as in the design).
function Logo({ t, s }: { t: SharedValue<number>; s: number }) {
  const G = 150; // glow box (design units)
  const style = useAnimatedStyle(() => {
    const dr = P(t.value, 3.5, 4.1);
    return { opacity: dr > 0 ? cl(dr * 3, 0, 1) : 0, transform: [{ scale: eob(dr) }] };
  });
  return (
    <Animated.View
      style={[{ position: "absolute", left: (CX - G / 2) * s, top: (CY - G / 2) * s, width: G * s, height: G * s, alignItems: "center", justifyContent: "center" }, style]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${G} ${G}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="logoGlow" cx={G / 2} cy={G / 2} r={G / 2} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#C4122F" stopOpacity={0.22} />
            <Stop offset="1" stopColor="#C4122F" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={G / 2} cy={G / 2} r={G / 2} fill="url(#logoGlow)" />
      </Svg>
      <Image source={LOGO_SRC} style={{ width: LOGO_W * s, height: LOGO_H * s }} resizeMode="contain" accessible={false} />
    </Animated.View>
  );
}

// One letter of the app name: rises and fades in, a little after the previous one.
function Letter({ ch, i, t, s }: { ch: string; i: number; t: SharedValue<number>; s: number }) {
  const style = useAnimatedStyle(() => {
    const e = eo(cl((t.value - 3.9 - i * 0.04) / 0.5, 0, 1));
    return { opacity: e, transform: [{ translateY: (1 - e) * 16 * s }] };
  });
  return (
    <Animated.Text allowFontScaling={false} style={[{ fontFamily: F.sansXBold, fontSize: 29 * s, lineHeight: 36 * s, color: INK, includeFontPadding: false, marginHorizontal: 0.3 * s }, style]}>
      {ch === " " ? "\u00A0" : ch}
    </Animated.Text>
  );
}

function Backdrop({ width, height, s, ox, oy }: { width: number; height: number; s: number; ox: number; oy: number }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <SvgLinearGradient id="bgLin" x1="0" y1="0" x2="0" y2={height} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={BG_TOP} />
          <Stop offset="0.55" stopColor={BG_MID} />
          <Stop offset="1" stopColor={BG_BOTTOM} />
        </SvgLinearGradient>
        <RadialGradient id="bgGlow" cx={ox + CX * s} cy={oy + CY * s} r={230 * s} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.85} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill="url(#bgLin)" />
      <Rect x={0} y={0} width={width} height={height} fill="url(#bgGlow)" />
    </Svg>
  );
}

type SplashPhase = "connectivity" | "branding";
type Props = { phase: SplashPhase; tagline?: string };

export default function SplashAnimation({ phase, tagline = "" }: Props) {
  const { width, height } = useWindowDimensions();
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduceMotion(!!v))
      .catch(() => alive && setReduceMotion(false));
    return () => {
      alive = false;
    };
  }, []);

  // Wait for the (near-instant) OS answer so the first frame is already correct.
  if (reduceMotion === null) return <View style={[StyleSheet.absoluteFill, { backgroundColor: BG_MID }]} />;
  return <Stage width={width} height={height} phase={phase} tagline={tagline} still={reduceMotion} />;
}

function Stage({ width, height, phase, tagline, still }: {
  width: number;
  height: number;
  phase: SplashPhase;
  tagline: string;
  still: boolean;
}) {
  const { isRTL } = useLanguage();
  // The 360 x 720 design is fitted to the screen and centred; the background fills the whole screen.
  const s = Math.min(width / W, height / H);
  const ox = (width - W * s) / 2;
  const oy = (height - H * s) / 2;

  const phaseStart = phase === "connectivity" ? 0 : CONNECTIVITY_END;
  const phaseEnd = phase === "connectivity" ? CONNECTIVITY_END : TOT;
  const phaseDuration = phase === "connectivity" ? BLOOD_GROUPS_DURATION_MS : BRANDING_DURATION_MS;

  const t = useSharedValue(still ? phaseEnd : phaseStart);
  useEffect(() => {
    t.value = phaseStart;
    if (still) {
      t.value = phaseEnd;
      return;
    }
    t.value = withTiming(phaseEnd, { duration: phaseDuration, easing: Easing.linear });
  }, [phase, phaseStart, phaseEnd, phaseDuration, still, t]);

  // The whole network + drop beats twice after it has formed.
  const beatStyle = useAnimatedStyle(() => {
    const k = 1 + bump(t.value - 3.95, 0.3) * 0.07 + bump(t.value - 4.25, 0.3) * 0.05;
    return { transform: [{ scale: k }] };
  });
  const taglineStyle = useAnimatedStyle(() => ({ opacity: 0.9 * eo(P(t.value, 4.3, 4.9)) }));
  const footStyle = useAnimatedStyle(() => ({ opacity: 0.8 * eo(P(t.value, 4.7, 5.2)) }));

  const letters = useMemo(() => [...APP_NAME], []);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible accessibilityLabel={APP_NAME}>
      <StatusBar style="dark" />
      <Backdrop width={width} height={height} s={s} ox={ox} oy={oy} />
      <View style={{ position: "absolute", left: ox, top: oy, width: W * s, height: H * s }}>
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: "50% 45.8333%" }, beatStyle]}>
          <Svg width={W * s} height={H * s} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
            {phase === "connectivity" && DONORS.map((d) => (
              <DonorPaths key={`e${d}`} d={d} t={t} />
            ))}
            {DONORS.map((i) => (
              <NodeShapes key={`n${i}`} i={i} t={t} />
            ))}
          </Svg>
          {phase === "connectivity" && DONORS.map((i) => (
            <NodeLabel key={`l${i}`} i={i} t={t} s={s} />
          ))}
          {phase === "branding" && <Logo t={t} s={s} />}
        </Animated.View>

        {phase === "branding" && (
          <>
            {/* app name, tagline and footer line (outside the beat) */}
            <View style={[styles.row, { top: 468 * s - 29 * s * 0.95 }]}>
              {letters.map((ch, i) => (
                <Letter key={i} ch={ch} i={i} t={t} s={s} />
              ))}
            </View>
            <Animated.Text
              allowFontScaling={false}
              style={[
                styles.tagline,
                { top: 494 * s - 10 * s, fontSize: 10 * s, lineHeight: 16 * s, letterSpacing: isRTL ? 0 : 2.4 * s },
                taglineStyle,
              ]}
            >
              {tagline}
            </Animated.Text>
            <Animated.View style={[styles.footRule, { left: 162 * s, top: 648 * s, width: 36 * s, height: 2.5 * s }, footStyle]} />
            <Animated.Text
              allowFontScaling={false}
              style={[styles.foot, { top: 672 * s - 9.5 * s, fontSize: 9.5 * s, lineHeight: 14 * s, letterSpacing: 1.6 * s }, footStyle]}
            >
              {APP_POWERED_BY}
            </Animated.Text>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nodeLabel: {
    position: "absolute",
    left: 0,
    top: 0,
    textAlign: "center",
    color: "#FFFFFF",
    fontFamily: F.sansXBold,
    includeFontPadding: false,
  },
  row: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", alignItems: "center" },
  tagline: { position: "absolute", left: 0, right: 0, textAlign: "center", color: SOFT, fontFamily: F.sansMed, includeFontPadding: false },
  footRule: { position: "absolute", backgroundColor: SOFT },
  foot: { position: "absolute", left: 0, right: 0, textAlign: "center", color: SOFT, fontFamily: F.sansMed, includeFontPadding: false },
});
