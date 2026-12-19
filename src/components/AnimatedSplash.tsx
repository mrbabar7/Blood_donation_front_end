import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Image,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import Animated, {
  Easing,
  SharedValue,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import { APP_NAME, APP_POWERED_BY } from "../constants/brand";
import { F } from "../theme/fonts";
import { useLanguage } from "../context/LanguageContext";

// Launch animation, shown every time the app starts ("Every Type"):
//
//   1. the eight blood types pop in around a ring and light up the real donation paths between
//      them (who can give to whom: O- to everyone, AB+ receives from everyone, ...), with
//      small pulses travelling along each path
//   2. the blood-group network stays visible and continues pulsing in the upper section
//   3. the logo and app branding reveal in the lower section while the network remains active
//
// Everything is drawn natively with react-native-svg and driven by ONE Reanimated shared value
// (time), so it runs on the UI thread and stays smooth while the app boots behind it. The
// background is the app's soft mint (same as the native launch splash); the eight blood-type
// colours are the animation's own. Purely visual: it owns no routing (app/index.tsx still decides
// where the app goes next).
//
// Honours the OS "reduce motion" setting: the final frame is shown immediately.

// The full choreography runs at its authored pace so every reveal has time to settle.
const TOT = 5.6; // complete animation timeline in seconds
export const SPLASH_DURATION_MS = TOT * 1000;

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
const CY = 205; // keep the blood-group network in the upper section
const TY = ["O−", "O+", "A−", "A+", "B−", "B+", "AB−", "AB+"];
const DC = [
  "#c4122f",
  "#e5384f",
  "#d98200",
  "#f0a500",
  "#1b86bd",
  "#2fa6e0",
  "#7a45d1",
  "#9a73ee",
];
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
      if (
        d !== r &&
        (ABO[d] === 0 || ABO[d] === ABO[r] || ABO[r] === 3) &&
        (RH[d] === 0 || RH[r] === 1)
      ) {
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
const morph = (_t: number) => {
  "worklet";
  // The network remains fully expanded and visible for the entire splash.
  return { m: 0, R: 112, rot: 0 };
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
    out +=
      "M" +
      f1(a.x) +
      " " +
      f1(a.y) +
      "Q" +
      f1(a.x + (cx - a.x) * u) +
      " " +
      f1(a.y + (cy - a.y) * u) +
      " " +
      f1(ex) +
      " " +
      f1(ey);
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
      out +=
        "M" +
        f1(x - 2.2) +
        " " +
        f1(y) +
        "a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0";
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
    const al = eo(P(tv, 0.9, 2.2));
    return { d: edgesPath(d, tv), strokeOpacity: 0.6 * al };
  });
  const dots = useAnimatedProps(() => {
    const tv = t.value;
    const al = eo(P(tv, 1.1, 2.3));
    return { d: pulsesPath(d, tv), fillOpacity: 0.9 * al };
  });
  return (
    <>
      <AnimatedPath
        animatedProps={line}
        d="M0 0"
        stroke={DC[d]}
        strokeWidth={d === 0 ? 1.8 : 1.3}
        fill="none"
        strokeLinecap="round"
      />
      <AnimatedPath animatedProps={dots} d="M0 0" fill={DC[d]} />
    </>
  );
}

// A blood-type node: soft glow + body that pops in and stays visible throughout the splash.
function NodeShapes({ i, t }: { i: number; t: SharedValue<number> }) {
  const glow = useAnimatedProps(() => {
    const tv = t.value;
    const { m, R, rot } = morph(tv);
    const p = nodeAt(i, R, rot);
    const pop = eob(P(tv, 0.2 + i * 0.1, 0.65 + i * 0.1));
    const nr = 15 * pop;
    return { cx: p.x, cy: p.y, r: nr * 1.9, opacity: 0.25 * cl(pop, 0, 1) };
  });
  const body = useAnimatedProps(() => {
    const tv = t.value;
    const { m, R, rot } = morph(tv);
    const p = nodeAt(i, R, rot);
    const pop = eob(P(tv, 0.2 + i * 0.1, 0.65 + i * 0.1));
    return { cx: p.x, cy: p.y, r: 15 * pop, opacity: cl(pop, 0, 1) };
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
      d:
        "M" +
        f1(x0) +
        " " +
        f1(y0) +
        "A" +
        f1(R) +
        " " +
        f1(R) +
        " 0 0 1 " +
        f1(x1) +
        " " +
        f1(y1),
      strokeOpacity: Math.pow(m, 0.8),
      strokeWidth: lp(2, 14, m),
    };
  });
  return (
    <>
      <AnimatedPath
        animatedProps={arc}
        d="M0 0"
        stroke={DC[i]}
        fill="none"
        strokeOpacity={0}
      />
      <AnimatedCircle
        animatedProps={glow}
        cx={CX}
        cy={CY}
        r={0}
        fill={DC[i]}
        opacity={0}
      />
      <AnimatedCircle
        animatedProps={body}
        cx={CX}
        cy={CY}
        r={0}
        fill={DC[i]}
        opacity={0}
      />
    </>
  );
}

// "O+", "A-"... printed on the node while it is still a node.
function NodeLabel({
  i,
  t,
  s,
}: {
  i: number;
  t: SharedValue<number>;
  s: number;
}) {
  const style = useAnimatedStyle(() => {
    const tv = t.value;
    const { m, R, rot } = morph(tv);
    const p = nodeAt(i, R, rot);
    const pop = eob(P(tv, 0.2 + i * 0.1, 0.65 + i * 0.1));
    return {
      opacity: cl(pop, 0, 1),
      transform: [
        { translateX: (p.x - 16) * s },
        { translateY: (p.y - 8) * s },
      ],
    };
  });
  return (
    <Animated.Text
      allowFontScaling={false}
      style={[
        styles.nodeLabel,
        { width: 32 * s, fontSize: 11 * s, lineHeight: 16 * s },
        style,
      ]}
    >
      {TY[i]}
    </Animated.Text>
  );
}

// The app logo reveals independently below the persistent blood-group network.
function Logo({ t, s }: { t: SharedValue<number>; s: number }) {
  const G = 150; // glow box (design units)
  const style = useAnimatedStyle(() => {
    const dr = P(t.value, 1.9, 2.8);
    return {
      opacity: dr > 0 ? cl(dr * 2.5, 0, 1) : 0,
      transform: [{ scale: eob(dr) }],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: (CX - G / 2) * s,
          top: (410 - G / 2) * s,
          width: G * s,
          height: G * s,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >

      <Image
        source={LOGO_SRC}
        style={{ width: LOGO_W * s, height: LOGO_H * s }}
        resizeMode="contain"
        accessible={false}
      />
    </Animated.View>
  );
}

// One letter of the app name: rises and fades in, a little after the previous one.
function Letter({
  ch,
  i,
  t,
  s,
}: {
  ch: string;
  i: number;
  t: SharedValue<number>;
  s: number;
}) {
  const style = useAnimatedStyle(() => {
    const e = eo(cl((t.value - 2.65 - i * 0.035) / 0.42, 0, 1));
    return { opacity: e, transform: [{ translateY: (1 - e) * 16 * s }] };
  });
  return (
    <Animated.Text
      allowFontScaling={false}
      style={[
        {
          fontFamily: F.sansXBold,
          fontSize: 29 * s,
          lineHeight: 36 * s,
          color: INK,
          includeFontPadding: false,
          marginHorizontal: 0.3 * s,
        },
        style,
      ]}
    >
      {ch === " " ? "\u00A0" : ch}
    </Animated.Text>
  );
}

function Backdrop({
  width,
  height,
  s,
  ox,
  oy,
}: {
  width: number;
  height: number;
  s: number;
  ox: number;
  oy: number;
}) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <SvgLinearGradient
          id="bgLin"
          x1="0"
          y1="0"
          x2="0"
          y2={height}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={BG_TOP} />
          <Stop offset="0.55" stopColor={BG_MID} />
          <Stop offset="1" stopColor={BG_BOTTOM} />
        </SvgLinearGradient>
        <RadialGradient
          id="bgGlow"
          cx={ox + CX * s}
          cy={oy + CY * s}
          r={230 * s}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.85} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill="url(#bgLin)" />
      <Rect x={0} y={0} width={width} height={height} fill="url(#bgGlow)" />
    </Svg>
  );
}

type Props = { tagline: string; onComplete: () => void };

export default function AnimatedSplash({ tagline, onComplete }: Props) {
  const { width, height } = useWindowDimensions();
  // Start rendering immediately. Waiting for the OS accessibility query here used
  // to expose a blank mint frame after the native splash disappeared.
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive && value) setReduceMotion(true);
      })
      .catch(() => {
        // If the OS query is unavailable, play the full animation.
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Stage
      width={width}
      height={height}
      tagline={tagline}
      still={reduceMotion}
      onComplete={onComplete}
    />
  );
}

function Stage({
  width,
  height,
  tagline,
  still,
  onComplete,
}: {
  width: number;
  height: number;
  tagline: string;
  still: boolean;
  onComplete: () => void;
}) {
  const { isRTL } = useLanguage();
  // The 360 x 720 design is fitted to the screen and centred; the background fills the whole screen.
  // Fill the complete device height. A slight horizontal crop is preferable
  // to leaving a large unused band beneath the branding on tall phones.
  const s = Math.max(width / W, height / H);
  const ox = (width - W * s) / 2;
  const oy = (height - H * s) / 2;

  const t = useSharedValue(0);
  const completedRef = useRef(false);
  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    completedRef.current = false;

    if (still) {
      // Respect the operating system's reduced-motion preference while still
      // completing the startup hand-off through the same callback.
      t.value = TOT;
      finish();
      return;
    }

    t.value = 0;
    t.value = withTiming(
      TOT,
      {
        duration: SPLASH_DURATION_MS,
        easing: Easing.linear,
      },
      (finished) => {
        if (finished) runOnJS(finish)();
      },
    );

    return () => {
      cancelAnimation(t);
    };
  }, [still, t, finish]);

  // The network remains in the upper section; branding animates independently below it.
  const beatStyle = useAnimatedStyle(() => {
    const k =
      1 + bump(t.value - 2.75, 0.3) * 0.035 + bump(t.value - 3.1, 0.3) * 0.025;
    return { transform: [{ scale: k }] };
  });
  const taglineStyle = useAnimatedStyle(() => ({
    opacity: 0.9 * eo(P(t.value, 3.35, 3.9)),
  }));
  const footStyle = useAnimatedStyle(() => ({
    opacity: 0.8 * eo(P(t.value, 4.05, 4.55)),
  }));

  const letters = useMemo(() => [...APP_NAME], []);

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible
      accessibilityLabel={APP_NAME}
    >
      <StatusBar style="dark" />
      <Backdrop width={width} height={height} s={s} ox={ox} oy={oy} />
      <View
        style={{
          position: "absolute",
          left: ox,
          top: oy,
          width: W * s,
          height: H * s,
        }}
      >
        <Animated.View style={[StyleSheet.absoluteFill, beatStyle]}>
          <Svg
            width={W * s}
            height={H * s}
            viewBox={`0 0 ${W} ${H}`}
            style={StyleSheet.absoluteFill}
          >
            {DONORS.map((d) => (
              <DonorPaths key={`e${d}`} d={d} t={t} />
            ))}
            {DONORS.map((i) => (
              <NodeShapes key={`n${i}`} i={i} t={t} />
            ))}
          </Svg>
          {DONORS.map((i) => (
            <NodeLabel key={`l${i}`} i={i} t={t} s={s} />
          ))}
          <Logo t={t} s={s} />
        </Animated.View>

        {/* app name, tagline and footer line (outside the beat) */}
        <View style={[styles.row, { top: 510 * s - 29 * s * 0.95 }]}>
          {letters.map((ch, i) => (
            <Letter key={i} ch={ch} i={i} t={t} s={s} />
          ))}
        </View>
        <Animated.Text
          allowFontScaling={false}
          style={[
            styles.tagline,
            {
              top: 540 * s - 10 * s,
              fontSize: 10 * s,
              lineHeight: 16 * s,
              letterSpacing: isRTL ? 0 : 2.4 * s,
            },
            taglineStyle,
          ]}
        >
          {tagline}
        </Animated.Text>
        <Animated.View
          style={[
            styles.footRule,
            { left: 162 * s, top: 650 * s, width: 36 * s, height: 2.5 * s },
            footStyle,
          ]}
        />
        <Animated.Text
          allowFontScaling={false}
          style={[
            styles.foot,
            {
              top: 674 * s - 9.5 * s,
              fontSize: 9.5 * s,
              lineHeight: 14 * s,
              letterSpacing: 1.6 * s,
            },
            footStyle,
          ]}
        >
          {APP_POWERED_BY}
        </Animated.Text>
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
  row: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  tagline: {
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    color: SOFT,
    fontFamily: F.sansMed,
    includeFontPadding: false,
  },
  footRule: { position: "absolute", backgroundColor: SOFT },
  foot: {
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    color: SOFT,
    fontFamily: F.sansMed,
    includeFontPadding: false,
  },
});
