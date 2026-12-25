// Onboarding illustrations (design: "Bold Hero"). The three pictures are drawn with react-native-svg
// (vectors: crisp on every density, a few KB each, no bitmaps) and animated with Reanimated, so
// everything runs on the UI thread. Performance rules:
//   * animations only run for the ACTIVE slide; leaving a slide stops and resets its animations,
//   * entrance animations replay each time a slide becomes active (as in the design),
//   * with "reduce motion" on, every picture is shown in its final state with no animation.
// Picture labels (names, "Hospital", "4 min" ...) are part of the artwork, like screenshots.
import React, { cloneElement, memo, useEffect } from "react";
import type { ReactElement } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, Pattern, Rect, Stop, Text } from "react-native-svg";
import { F } from "../../theme/fonts";

const BW = 300; // artwork box (design units)
const BH = 270;
const EASE = Easing.bezier(0.25, 0.1, 0.25, 1); // CSS "ease"

export type ArtProps = { s: number; active: boolean };

// ---------------------------------------------------------------- animation hooks
/** 0 -> 1 once, after `delay`, each time the slide becomes active. Reset to 0 when it leaves. */
function useEnter(active: boolean, delay: number, duration: number, easing = EASE): SharedValue<number> {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(v);
    if (!active) {
      v.value = 0;
      return;
    }
    if (reduce) {
      v.value = 1;
      return;
    }
    v.value = 0;
    v.value = withDelay(delay, withTiming(1, { duration, easing }));
    return () => cancelAnimation(v);
  }, [active, reduce, delay, duration, easing, v]);
  return v;
}

/** 0 -> 1, repeating forever (restarts at 0) while active. Stays at 0 with reduce motion. */
function useLoop(active: boolean, duration: number, delay = 0, easing = EASE): SharedValue<number> {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(v);
    v.value = 0;
    if (!active || reduce) return;
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration, easing }), -1, false));
    return () => cancelAnimation(v);
  }, [active, reduce, duration, delay, easing, v]);
  return v;
}

/** Gentle up/down float (the design's `fl` keyframes). */
function useFloat(active: boolean, duration: number, amp: number) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(v);
    v.value = 0;
    if (!active || reduce) return;
    v.value = withRepeat(withTiming(1, { duration: duration / 2, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(v);
  }, [active, reduce, duration, v]);
  return useAnimatedStyle(() => ({ transform: [{ translateY: -amp * v.value }] }));
}

// ---------------------------------------------------------------- shared svg pieces
const GRADS: [string, string, string, boolean][] = [
  ["gR", "#ff6b78", "#d4143a", true],
  ["gT", "#3fe0c0", "#0b9a82", true],
  ["gS", "#2fd9b6", "#087560", false],
  ["gI", "#8f9cf5", "#4b57c9", false],
  ["gP", "#ffb4bd", "#ee6b7c", false],
  ["gO", "#ffcf6b", "#f08a1c", false],
];
function Gradients() {
  return (
    <Defs>
      {GRADS.map(([id, a, b, vertical]) => (
        <LinearGradient key={id} id={id} x1="0" y1="0" x2={vertical ? "0" : "1"} y2="1">
          <Stop offset="0" stopColor={a} />
          <Stop offset="1" stopColor={b} />
        </LinearGradient>
      ))}
    </Defs>
  );
}

// Soft drop shadow. react-native-svg filters are not reliable on every platform, so the design's
// blurred shadow is built from a few faint, widening strokes of the same shape (cheap, static).
const SH_LAYERS: [number, number][] = [[28, 0.012], [22, 0.014], [16, 0.016], [11, 0.018], [6, 0.02]];
function Sh({ children }: { children: ReactElement<any> }) {
  return (
    <G transform="translate(0 5)">
      {SH_LAYERS.map(([w, o], i) =>
        cloneElement(children, {
          key: i,
          fill: "#073c32",
          fillOpacity: o,
          stroke: "#073c32",
          strokeOpacity: o,
          strokeWidth: w,
          strokeLinejoin: "round",
          opacity: undefined,
        })
      )}
    </G>
  );
}

/** One transparent full-size svg layer, so each group can float / fade on its own. */
function Layer({ s, style, children, overlay }: { s: number; style?: any; children?: React.ReactNode; overlay?: React.ReactNode }) {
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width={BW * s} height={BH * s} viewBox={`0 0 ${BW} ${BH}`}>
        <Gradients />
        {children}
      </Svg>
      {overlay}
    </Animated.View>
  );
}

function ArtBox({ s, active, children }: { s: number; active: boolean; children: React.ReactNode }) {
  const float = useFloat(active, 5000, 5 * s);
  return (
    <Animated.View
      style={[{ width: BW * s, height: BH * s }, float]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </Animated.View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Match-percentage ring that fills in. */
function RingArc({ cx, cy, r, pct, p }: { cx: number; cy: number; r: number; pct: number; p: SharedValue<number> }) {
  const C = 2 * Math.PI * r;
  const props = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - (pct / 100) * p.value) }));
  return (
    <AnimatedCircle
      cx={cx}
      cy={cy}
      r={r}
      fill="none"
      stroke="#0b816b"
      strokeWidth={4.5}
      strokeLinecap="round"
      strokeDasharray={`${C} ${C}`}
      transform={`rotate(-90 ${cx} ${cy})`}
      animatedProps={props}
    />
  );
}

// ---------------------------------------------------------------- slide 1: live tracking
const ROUTE_LEN = 222; // M60 190 V128 H190 V98  =  62 + 130 + 30
function routePoint(t: number) {
  "worklet";
  const d = t * ROUTE_LEN;
  if (d < 62) return { x: 60, y: 190 - d };
  if (d < 192) return { x: 60 + (d - 62), y: 128 };
  return { x: 190, y: 128 - (d - 192) };
}

function Slide1({ s, active }: ArtProps) {
  const draw = useEnter(active, 300, 1500);
  const dotOn = useEnter(active, 1400, 200);
  const travel = useLoop(active, 3400, 1400, Easing.bezier(0.4, 0, 0.6, 1));
  const pulseOn = useEnter(active, 800, 1, Easing.linear);
  const pulse = useLoop(active, 2200, 800);
  const f1 = useFloat(active, 4000, 5 * s);
  const f2 = useFloat(active, 4600, 5 * s);
  const f3 = useFloat(active, 5200, 5 * s);
  const routeProps = useAnimatedProps(() => ({ strokeDashoffset: ROUTE_LEN * (1 - draw.value) }));
  const dotStyle = useAnimatedStyle(() => {
    const p = routePoint(travel.value);
    return { opacity: dotOn.value, transform: [{ translateX: (p.x - 7.75) * s }, { translateY: (p.y - 7.75) * s }] };
  });
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulseOn.value * 0.6 * (1 - pulse.value),
    transform: [{ scale: 0.3 + 2.1 * pulse.value }],
  }));
  return (
    <ArtBox s={s} active={active}>
      <Layer s={s}>
        <Defs>
          <ClipPath id="c1">
            <Rect x="10" y="10" width="280" height="250" rx="26" />
          </ClipPath>
          <Pattern id="bk" width="46" height="46" patternUnits="userSpaceOnUse">
            <Rect x="5" y="5" width="36" height="36" rx="7" fill="#dcebe6" />
          </Pattern>
        </Defs>

      <Sh>
        <Rect x="10" y="10" width="280" height="250" rx="26" fill="#e9f3f0" />
      </Sh>
      <Rect x="10" y="10" width="280" height="250" rx="26" fill="#e9f3f0" />
      <G clipPath="url(#c1)">
        <Rect x="10" y="10" width="280" height="250" fill="url(#bk)" />
        <Rect x="214" y="150" width="62" height="40" rx="12" fill="#cfe9d4" />
        <Path d="M-10 240C70 198 150 264 320 208" fill="none" stroke="#bfe3ee" strokeWidth="22" />
        <Path d="M0 128H300M190 0V270M60 0V270" stroke="#fff" strokeWidth="9" fill="none" />
        <Path d="M0 128H300M190 0V270M60 0V270" stroke="#cfdcd8" strokeWidth="1" strokeDasharray="5 5" fill="none" />
      </G>
      <Path id="rt1" d="M60 190V128H190V98" fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
      <G transform="translate(60,190)">
        <Path d="M0 0C-3-6-10-12-10-18A10 10 0 1 1 10-18C10-12 3-6 0 0Z" fill="url(#gT)" transform="scale(1.15)" />
        <Circle cy="-20.700" r="5.500" fill="#fff" />
        <Path d="M-2.600-20.600l1.800 1.800 3.400-3.600" fill="none" stroke="#0b9a82" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" />
      </G>
      <G transform="translate(206,58)">
        <Sh>
          <Rect width="74" height="20" rx="10" fill="#e63946" />
        </Sh>
        <Rect width="74" height="20" rx="10" fill="#e63946" />
        <Text x="37" y="13.600" textAnchor="middle" fontSize="9" fill="#fff" fontFamily={F.sansXBold}>Needs B+</Text>
      </G>
      <G transform="translate(22,214)">
        <Sh>
          <Rect width="188" height="40" rx="20" fill="#fff" />
        </Sh>
        <Rect width="188" height="40" rx="20" fill="#fff" />
        <Circle cx="21" cy="20" r="13" fill="url(#gT)" />
        <Circle cx="21" cy="16" r="4.200" fill="#fff" />
        <Path d="M13.500 27.500c1-5.500 4-6.800 7.500-6.800s6.500 1.300 7.500 6.800z" fill="#fff" />
        <Circle cx="30" cy="29" r="4.500" fill="#12b392" stroke="#fff" strokeWidth="1.500" />
        <Path d="M28 29l1.400 1.400 2.600-2.800" fill="none" stroke="#fff" strokeWidth="1.200" strokeLinecap="round" />
        <Text x="43" y="18" fontSize="10" fill="#0c3b34" fontFamily={F.sansXBold}>Donor on the way</Text>
        <Text x="43" y="30" fontSize="8.500" fill="#6a8c84" fontFamily={F.sansMed}>1.2 km away</Text>
        <Rect x="138" y="12" width="40" height="16" rx="8" fill="#e5f6f2" />
        <Text x="158" y="23.500" fontSize="8.500" textAnchor="middle" fill="#0b816b" fontFamily={F.sansXBold}>4 min</Text>
      </G>
      </Layer>
      <Animated.View
        pointerEvents="none"
        style={[{ position: "absolute", left: (190 - 12) * s, top: (98 - 5) * s, width: 24 * s, height: 10 * s }, pulseStyle]}
      >
        <Svg width="100%" height="100%" viewBox="-12 -5 24 10">
          <Ellipse rx={12} ry={5} fill="#e63946" />
        </Svg>
      </Animated.View>
      <Layer s={s}>
        <AnimatedPath
          d="M60 190V128H190V98"
          fill="none"
          stroke="#e63946"
          strokeWidth={5.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${ROUTE_LEN} ${ROUTE_LEN}`}
          animatedProps={routeProps}
        />

      <G transform="translate(190,98)">
        <Path d="M0 0C-3-6-10-12-10-18A10 10 0 1 1 10-18C10-12 3-6 0 0Z" fill="url(#gR)" transform="scale(1.5)" />
        <Circle cy="-27" r="7" fill="#fff" />
        <Path d="M0-33c2.400 3.400 4.200 4.800 4.200 7a4.200 4.200 0 0 1-8.400 0c0-2.200 1.800-3.600 4.200-7z" fill="#e63946" />
      </G>
      </Layer>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            left: 0,
            top: 0,
            width: 15.5 * s,
            height: 15.5 * s,
            borderRadius: 8 * s,
            backgroundColor: "#12b392",
            borderWidth: 2.5 * s,
            borderColor: "#fff",
          },
          dotStyle,
        ]}
      />
      <Layer s={s} style={f2}>

      <G transform="translate(112,70)">
        <G >
          <Sh>
            <Circle r="17" fill="#fff" />
          </Sh>
          <Circle r="17" fill="#fff" />
        </G>
        <Rect x="-2" y="-12" width="4" height="3" fill="#b30f26" />
        <Rect x="-7" y="-9" width="14" height="19" rx="4.500" fill="#e63946" />
        <Path d="M0-3.500C2-.5 3.800 1 3.800 3.200a3.800 3.800 0 0 1-7.600 0C-3.800 1-2-.5 0-3.500z" fill="#fff" />
        <Rect x="-1" y="10" width="2" height="4" fill="#b30f26" />
        <Rect x="-26.5" y="21.5" width="53" height="12" rx="6" fill="#fff" fillOpacity=".94" />
        <Text x="0" y="30" textAnchor="middle" fontSize="7.5" fill="#2c5a52" fontFamily={F.sansXBold}>Blood bank</Text>
      </G>
      </Layer>
      <Layer s={s} style={f1}>

      <G transform="translate(252,132)">
        <G >
          <Sh>
            <Circle r="17" fill="#fff" />
          </Sh>
          <Circle r="17" fill="#fff" />
        </G>
        <Path d="M-9-7l9-5 9 5z" fill="#b30f26" />
        <Rect x="-8" y="-7" width="16" height="15" rx="2" fill="#e63946" />
        <Path d="M-1.600-4.600h3.200v2.400h2.400v3.200h-2.400v2.400h-3.200v-2.400h-2.400v-3.200h2.400z" fill="#fff" />
        <Rect x="-2" y="4" width="4" height="4" rx=".8" fill="#fff" />
        <Rect x="-22.2" y="21.5" width="44.4" height="12" rx="6" fill="#fff" fillOpacity=".94" />
        <Text x="0" y="30" textAnchor="middle" fontSize="7.5" fill="#2c5a52" fontFamily={F.sansXBold}>Hospital</Text>
      </G>
      </Layer>
      <Layer s={s} style={f3}>

      <G transform="translate(246,196)">
        <G >
          <Sh>
            <Rect x="-23" y="-15" width="46" height="30" rx="10" fill="#fff" />
          </Sh>
          <Rect x="-23" y="-15" width="46" height="30" rx="10" fill="#fff" />
        </G>
        <Rect x="-8" y="-12" width="7" height="3" rx="1" fill="#3d8dff" />
        <Rect x="-16" y="-8" width="19" height="14" rx="2.500" fill="#e63946" />
        <Path d="M3-8h6.500l5 5v9H3z" fill="#e63946" />
        <Path d="M5-6h4l2.800 3H5z" fill="#fff" />
        <Path d="M-8.800-5h1.800v2.500h2.500v1.800h-2.500v2.500h-1.800v-2.500h-2.500v-1.800h2.500z" fill="#fff" transform="translate(1.500,1.500)" />
        <Circle cx="-9" cy="7" r="3.200" fill="#0c3b34" />
        <Circle cx="8" cy="7" r="3.200" fill="#0c3b34" />
        <Circle cx="-9" cy="7" r="1.100" fill="#fff" />
        <Circle cx="8" cy="7" r="1.100" fill="#fff" />
        <Rect x="-24.349999999999998" y="20.5" width="48.699999999999996" height="12" rx="6" fill="#fff" fillOpacity=".94" />
        <Text x="0" y="29" textAnchor="middle" fontSize="7.5" fill="#2c5a52" fontFamily={F.sansXBold}>Ambulance</Text>
      </G>
      </Layer>
    </ArtBox>
  );
}

// ---------------------------------------------------------------- slide 2: ranked matching
function Slide2({ s, active }: ArtProps) {
  const e1 = useEnter(active, 100, 600);
  const e2 = useEnter(active, 280, 600);
  const e3 = useEnter(active, 460, 600);
  const ring = useEnter(active, 500, 1200);
  const rise = (e: SharedValue<number>) => {
    "worklet";
    return { opacity: e.value, transform: [{ translateY: (1 - e.value) * 26 * s }] };
  };
  const st1 = useAnimatedStyle(() => rise(e1));
  const st2 = useAnimatedStyle(() => rise(e2));
  const st3 = useAnimatedStyle(() => rise(e3));
  return (
    <ArtBox s={s} active={active}>
      <Layer s={s} style={st1}>

      <Sh>
        <Rect x="18" y="12" width="264" height="114" rx="22" fill="#fff" />
      </Sh>
      <Rect x="18" y="12" width="264" height="114" rx="22" fill="#fff" />
      <Rect x="18" y="12" width="264" height="114" rx="22" fill="none" stroke="#0b816b" strokeWidth="2" />
      <Circle cx="44" cy="42" r="11" fill="#12b392" />
      <Text x="44" y="46" textAnchor="middle" fontSize="11" fill="#fff" fontFamily={F.sansXBold}>1</Text>
      <Circle cx="80" cy="42" r="17" fill="url(#gI)" />
      <Text x="80" y="46" textAnchor="middle" fontSize="10.500" fill="#fff" fontFamily={F.sansXBold}>AR</Text>
      <Circle cx="92.500" cy="54" r="5.500" fill="#12b392" stroke="#fff" strokeWidth="1.600" />
      <Path d="M90 54l1.600 1.600 2.800-3" fill="none" stroke="#fff" strokeWidth="1.200" strokeLinecap="round" />
      <Text x="104" y="38" fontSize="12.500" fill="#0c3b34" fontFamily={F.sansXBold}>Ahmed Raza</Text>
      <G transform="translate(178,25)">
        <Rect width="25" height="15" rx="7.500" fill="#fde4e7" />
        <Text x="12.500" y="10.800" textAnchor="middle" fontSize="8.500" fill="#d62d45" fontFamily={F.sansXBold}>B+</Text>
      </G>
      <Text x="104" y="53" fontSize="9" fill="#6a8c84" fontFamily={F.sansMed}>Lahore · 0.8 km away</Text>
      <Circle cx="248" cy="48" r="22" fill="none" stroke="#dbe9e5" strokeWidth="4.500" />
      <RingArc cx={248} cy={48} r={22} pct={98} p={ring} />
      <Text x="248" y="51.6" textAnchor="middle" fontSize="12" fill="#0c3b34" fontFamily={F.sansXBold}>98%</Text>
      <Text x="248" y="82" textAnchor="middle" fontSize="7" letterSpacing="1" fill="#6a8c84" fontFamily={F.sansXBold}>MATCH</Text>
      <G transform="translate(34,84)">
        <Rect width="52" height="20" rx="10" fill="#e5f6f2" />
        <Circle cx="10" cy="10" r="5" fill="#12b392" />
        <Path d="M7.700 10l1.700 1.700 3-3.200" fill="none" stroke="#fff" strokeWidth="1.400" strokeLinecap="round" />
        <Text x="19" y="13.300" fontSize="8.800" fill="#0c3b34" fontFamily={F.sansXBold}>Near</Text>
      </G>
      <G transform="translate(92,84)">
        <Rect width="68" height="20" rx="10" fill="#e5f6f2" />
        <Circle cx="10" cy="10" r="5" fill="#12b392" />
        <Path d="M7.700 10l1.700 1.700 3-3.200" fill="none" stroke="#fff" strokeWidth="1.400" strokeLinecap="round" />
        <Text x="19" y="13.300" fontSize="8.800" fill="#0c3b34" fontFamily={F.sansXBold}>Eligible</Text>
      </G>
      <G transform="translate(166,84)">
        <Rect width="68" height="20" rx="10" fill="#e5f6f2" />
        <Circle cx="10" cy="10" r="5" fill="#12b392" />
        <Path d="M7.700 10l1.700 1.700 3-3.200" fill="none" stroke="#fff" strokeWidth="1.400" strokeLinecap="round" />
        <Text x="19" y="13.300" fontSize="8.800" fill="#0c3b34" fontFamily={F.sansXBold}>Reliable</Text>
      </G>
      </Layer>
      <Layer s={s} style={st2}>

      <Sh>
        <Rect x="30" y="138" width="240" height="56" rx="18" fill="#fff" />
      </Sh>
      <Rect x="30" y="138" width="240" height="56" rx="18" fill="#fff" />
      <Circle cx="52" cy="166" r="9" fill="#e5f6f2" />
      <Text x="52" y="169.500" textAnchor="middle" fontSize="10" fill="#0c3b34" fontFamily={F.sansXBold}>2</Text>
      <Circle cx="82" cy="166" r="14" fill="url(#gP)" />
      <Text x="82" y="170" textAnchor="middle" fontSize="9.500" fill="#fff" fontFamily={F.sansXBold}>FN</Text>
      <Text x="104" y="163" fontSize="11" fill="#0c3b34" fontFamily={F.sansXBold}>Farah Noor</Text>
      <G transform="translate(166,152)">
        <Rect width="25" height="15" rx="7.500" fill="#fde4e7" />
        <Text x="12.500" y="10.800" textAnchor="middle" fontSize="8.500" fill="#d62d45" fontFamily={F.sansXBold}>B+</Text>
      </G>
      <Text x="104" y="176" fontSize="8.800" fill="#6a8c84" fontFamily={F.sans}>1.6 km away</Text>
      <Circle cx="242" cy="166" r="14" fill="none" stroke="#dbe9e5" strokeWidth="4.500" />
      <RingArc cx={242} cy={166} r={14} pct={91} p={ring} />
      <Text x="242" y="169.6" textAnchor="middle" fontSize="9.5" fill="#0c3b34" fontFamily={F.sansXBold}>91%</Text>
      </Layer>
      <Layer s={s} style={st3}>

      <Sh>
        <Rect x="42" y="206" width="216" height="52" rx="17" fill="#fff" opacity=".95" />
      </Sh>
      <Rect x="42" y="206" width="216" height="52" rx="17" fill="#fff" opacity=".95" />
      <Circle cx="62" cy="232" r="9" fill="#e5f6f2" />
      <Text x="62" y="235.500" textAnchor="middle" fontSize="10" fill="#0c3b34" fontFamily={F.sansXBold}>3</Text>
      <Circle cx="90" cy="232" r="13" fill="url(#gO)" />
      <Text x="90" y="235.500" textAnchor="middle" fontSize="9" fill="#fff" fontFamily={F.sansXBold}>BS</Text>
      <Text x="110" y="229" fontSize="10.500" fill="#0c3b34" fontFamily={F.sansXBold}>Bilal Shah</Text>
      <G transform="translate(166,217)">
        <Rect width="25" height="15" rx="7.500" fill="#fde4e7" />
        <Text x="12.500" y="10.800" textAnchor="middle" fontSize="8.500" fill="#d62d45" fontFamily={F.sansXBold}>B+</Text>
      </G>
      <Text x="110" y="241" fontSize="8.500" fill="#6a8c84" fontFamily={F.sans}>2.4 km away</Text>
      <Circle cx="232" cy="232" r="13" fill="none" stroke="#dbe9e5" strokeWidth="4.500" />
      <RingArc cx={232} cy={232} r={13} pct={84} p={ring} />
      <Text x="232" y="235.6" textAnchor="middle" fontSize="9.5" fill="#0c3b34" fontFamily={F.sansXBold}>84%</Text>
      </Layer>
    </ArtBox>
  );
}

// ---------------------------------------------------------------- slide 3: verified & private
const CHECK_LEN = 61; // M-20 4 L-6 18 L22 -12

function LockWobble({ s, v }: { s: number; v: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(v.value, [0, 0.1, 0.2, 0.3, 1], [0, -8, 7, 0, 0])}deg` }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: "absolute", left: (164 + 8) * s, top: (64 + 3) * s, width: 11 * s, height: 14 * s }, style]}
    >
      <Svg width="100%" height="100%" viewBox="8 3 11 14">
        <Rect x="9" y="9" width="9" height="7.5" rx="1.8" fill="#0b816b" />
        <Path d="M10.8 9V7.2a2.7 2.7 0 0 1 5.4 0V9" fill="none" stroke="#0b816b" strokeWidth={1.6} />
      </Svg>
    </Animated.View>
  );
}

function Slide3({ s, active }: ArtProps) {
  const pop = useEnter(active, 200, 700, Easing.bezier(0.2, 1.6, 0.4, 1));
  const check = useEnter(active, 800, 600);
  const glowOn = useEnter(active, 1000, 1, Easing.linear);
  const glow = useLoop(active, 2400, 1000);
  const lock = useLoop(active, 2400, 1200, Easing.linear);
  const fCard = useFloat(active, 4600, 5 * s);
  const fContact = useFloat(active, 4000, 5 * s);
  const shieldStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, pop.value)),
    transform: [{ scale: 0.5 + 0.5 * pop.value }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOn.value * 0.6 * (1 - glow.value),
    transform: [{ scale: 0.3 + 2.1 * glow.value }],
  }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LEN * (1 - check.value) }));
  return (
    <ArtBox s={s} active={active}>
      <Layer s={s}>
<Path d="M258 150v10M253 155h10M36 178v8M32 182h8" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".9" />
      </Layer>
      <Layer s={s} style={fCard}>

      <G transform="rotate(-6 90 92)">
        <Sh>
          <Rect x="14" y="40" width="154" height="102" rx="14" fill="#fff" />
        </Sh>
        <Rect x="14" y="40" width="154" height="102" rx="14" fill="#fff" />
        <Path d="M14 54a14 14 0 0 1 14-14h126a14 14 0 0 1 14 14v10H14z" fill="url(#gS)" />
        <Path d="M30 46c1.800 2.600 3.200 3.700 3.200 5.400a3.200 3.200 0 0 1-6.400 0c0-1.700 1.400-2.800 3.200-5.400z" fill="#fff" />
        <Text x="40" y="55" fontSize="8" letterSpacing="1.200" fill="#fff" fontFamily={F.sansXBold}>DONOR ID</Text>
        <Text x="152" y="55" textAnchor="end" fontSize="8" fill="#fff" fontFamily={F.sansXBold}>B+</Text>
        <Rect x="26" y="74" width="38" height="46" rx="9" fill="url(#gI)" />
        <Circle cx="45" cy="90" r="7" fill="#fff" />
        <Path d="M32 117c1.500-9 7-11 13-11s11.500 2 13 11z" fill="#fff" />
        <Text x="74" y="86" fontSize="10.500" fill="#0c3b34" fontFamily={F.sansXBold}>Ahmed Raza</Text>
        <Rect x="74" y="93" width="64" height="5" rx="2.500" fill="#dbe9e5" />
        <Rect x="74" y="103" width="44" height="5" rx="2.500" fill="#dbe9e5" />
        <Rect x="26" y="126" width="2.6" height="9" fill="#9fb9b2" />
        <Rect x="30.6" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <Rect x="35.2" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <Rect x="39.8" y="126" width="2.6" height="9" fill="#9fb9b2" />
        <Rect x="44.4" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <Rect x="49" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <Rect x="53.599999999999994" y="126" width="2.6" height="9" fill="#9fb9b2" />
        <Rect x="58.199999999999996" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <Rect x="62.8" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <Rect x="67.4" y="126" width="2.6" height="9" fill="#9fb9b2" />
        <Rect x="72" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <Rect x="76.6" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <Rect x="81.19999999999999" y="126" width="2.6" height="9" fill="#9fb9b2" />
        <Rect x="85.8" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <Rect x="90.39999999999999" y="126" width="1.4" height="9" fill="#9fb9b2" />
        <G transform="translate(106,112)">
          <Rect width="56" height="18" rx="9" fill="#e5f6f2" />
          <Circle cx="10" cy="9" r="5" fill="#12b392" />
          <Path d="M7.700 9l1.700 1.700 3-3.200" stroke="#fff" fill="none" strokeWidth="1.300" strokeLinecap="round" />
          <Text x="20" y="12.300" fontSize="8" fill="#0b816b" fontFamily={F.sansXBold}>Verified</Text>
        </G>
      </G>
      </Layer>
      <Layer s={s} style={fContact} overlay={<LockWobble s={s} v={lock} />}>

      <Sh>
        <Rect x="150" y="14" width="138" height="82" rx="18" fill="#fff" />
      </Sh>
      <Rect x="150" y="14" width="138" height="82" rx="18" fill="#fff" />
      <Text x="166" y="35" fontSize="8" letterSpacing="1.200" fill="#6a8c84" fontFamily={F.sansXBold}>CONTACT</Text>
      <Text x="166" y="56" fontSize="13.500" fill="#0c3b34" fontFamily={F.sansXBold}>+92 3•• ••• ••21</Text>
      <G transform="translate(164,64)">
        <Rect width="110" height="21" rx="10.500" fill="#e5f6f2" />
        <Text x="24" y="14" fontSize="8.200" fill="#0b816b" fontFamily={F.sansXBold}>Hidden until confirmed</Text>
      </G>
      </Layer>
      <Animated.View
        pointerEvents="none"
        style={[
          { position: "absolute", left: (172 - 48) * s, top: (198 - 48) * s, width: 96 * s, height: 96 * s, borderRadius: 48 * s, backgroundColor: "#12b392" },
          glowStyle,
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[{ position: "absolute", left: (172 - 70) * s, top: (198 - 80) * s, width: 140 * s, height: 170 * s }, shieldStyle]}
      >
        <Svg width="100%" height="100%" viewBox="-70 -80 140 170">
          <Gradients />

        <Sh>
          <Path d="M0-62L54-44V8C54 42 26 62 0 74C-26 62-54 42-54 8V-44Z" fill="url(#gS)" />
        </Sh>
        <Path d="M0-62L54-44V8C54 42 26 62 0 74C-26 62-54 42-54 8V-44Z" fill="url(#gS)" />
        <Path d="M0-62L54-44V8C54 42 26 62 0 74Z" fill="#fff" opacity=".12" />
        <Path d="M0-50L42-36V8C42 34 20 50 0 60C-20 50-42 34-42 8V-36Z" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="1.500" />
          <AnimatedPath
            d="M-20 4L-6 18L22-12"
            fill="none"
            stroke="#fff"
            strokeWidth={9}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`}
            animatedProps={checkProps}
          />
        </Svg>
      </Animated.View>
    </ArtBox>
  );
}

export const OnboardingArt = [memo(Slide1), memo(Slide2), memo(Slide3)];
