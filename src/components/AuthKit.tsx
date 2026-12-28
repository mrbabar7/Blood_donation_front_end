import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  TextInput,
  TextInputProps,
  Animated,
  Easing,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { textStyle, inputStyle } from "../theme/typography";
import Icon from "./Icon";
import { LinearGradient } from "expo-linear-gradient";
import { cardDepth } from "../theme/depth";
import { BUTTON_RADIUS } from "../theme/tokens";

// Shared pieces for the auth flow screens (phone OTP, email OTP, forgot /
// reset password). Every size, colour and font here was measured from the
// redesign PDF (screens 06-09).

/** Back arrow + 16px SemiBold title, hairline underneath (top inset aware). */
export function AuthHeader({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { isRTL } = useLanguage();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: d.canvas }}>
      <LinearGradient
        pointerEvents="none"
        colors={[d.glow, d.canvas]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.4, y: 1 }}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: insets.top + 90,
        }}
      />
      <View
        style={[
          styles.headerRow,
          { flexDirection: isRTL ? "row-reverse" : "row" },
        ]}
      >
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[
            styles.backBtn,
            cardDepth(d.dark, 1),
            { backgroundColor: d.surface, borderColor: d.border },
          ]}
        >
          <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
            <Icon symbol="arrowBack" size="medium" tone="primary" />
          </View>
        </Pressable>
        <Text
          numberOfLines={1}
          accessibilityRole="header"
          style={[
            styles.headerTitle,
            { color: d.ink },
            isRTL ? { marginRight: 12 } : { marginLeft: 12 },
          ]}
        >
          {title}
        </Text>
      </View>
    </View>
  );
}

/** Two 4px progress segments + mono "STEP n/2" label. */
export function StepBar({ step, total = 2 }: { step: number; total?: number }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  return (
    <View
      style={[styles.stepRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}
    >
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={[styles.seg, { backgroundColor: i < step ? d.teal : d.track }]}
        />
      ))}
      <Text style={[styles.stepLabel, { color: d.muted }]}>
        {t("stepLabel")} {step}/{total}
      </Text>
    </View>
  );
}

/** Screen title (26px SemiBold, -0.02em) + optional subtitle. */
export function AuthTitle({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <View>
      <Text
        style={[
          styles.title,
          { color: d.ink, textAlign: isRTL ? "right" : "left" },
          isRTL && { lineHeight: 50 },
        ]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

export function AuthSubtitle({ children }: { children: React.ReactNode }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <Text
      style={[
        styles.subtitle,
        { color: d.text2, textAlign: isRTL ? "right" : "left" },
      ]}
    >
      {children}
    </Text>
  );
}

/** Monospace Medium inline value used inside subtitles (phone / email). */
export function Mono({ children }: { children: React.ReactNode }) {
  const d = useDesign();
  return (
    <Text style={{ fontFamily: F.monoMed, color: d.ink }}>{children}</Text>
  );
}

type OtpProps = {
  digits: string[];
  onChangeDigit: (value: string, index: number) => void;
  inputs: React.MutableRefObject<Array<TextInput | null>>;
  variant?: "default" | "verified";
  compact?: boolean; // reset-password uses 55px boxes / 22px digits
  autoFocus?: boolean;
  /** Several digits at once: pasted, or filled in by the phone. */
  onFill?: (value: string, index: number) => void;
};

/** Six code boxes: 1px border, teal 2px + tint when focused, green when verified. */
export function OtpBoxes({
  digits,
  onChangeDigit,
  inputs,
  variant = "default",
  compact,
  autoFocus,
  onFill,
}: OtpProps) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const [focused, setFocused] = useState<number | null>(autoFocus ? 0 : null);
  const verified = variant === "verified";
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
      {digits.map((v, i) => {
        const isFocus = focused === i && !verified;
        return (
          <TextInput
            key={i}
            ref={(r) => {
              inputs.current[i] = r;
            }}
            value={v}
            editable={!verified}
            autoFocus={autoFocus && i === 0}
            onFocus={() => setFocused(i)}
            onBlur={() => setFocused((f) => (f === i ? null : f))}
            onChangeText={(val) => (onFill && val.length > 1 ? onFill(val, i) : onChangeDigit(val, i))}
            onKeyPress={(e) => {
              if (e.nativeEvent.key === "Backspace" && !v && i > 0)
                inputs.current[i - 1]?.focus();
            }}
            keyboardType="number-pad"
            maxLength={onFill ? undefined : 1}
            textContentType={onFill ? "oneTimeCode" : undefined}
            autoComplete={onFill && i === 0 ? "one-time-code" : undefined}
            selectTextOnFocus
            caretHidden={false}
            cursorColor={d.teal}
            selectionColor={d.teal}
            style={[
              styles.box,
              { height: compact ? 55 : 61, fontSize: compact ? 22 : 24 },
              verified
                ? {
                    backgroundColor: d.okBg,
                    borderColor: d.okBorder,
                    borderWidth: 1,
                    color: d.okIcon,
                  }
                : isFocus
                  ? {
                      backgroundColor: d.tealTint,
                      borderColor: d.teal,
                      borderWidth: 2,
                      color: d.ink,
                    }
                  : {
                      backgroundColor: d.surface,
                      borderColor: d.border,
                      borderWidth: 1,
                      color: d.ink,
                    },
            ]}
          />
        );
      })}
    </View>
  );
}

/** Banner: warning (amber) / info (indigo) / success (green), icon + text. */
export function Banner({
  kind,
  text,
  icon,
}: {
  kind: "warn" | "info" | "ok";
  text: string;
  icon: MaterialSymbolName;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const c =
    kind === "warn"
      ? {
          bg: d.warnBg,
          border: d.warnBorder,
          icon: d.warnIcon,
          text: d.warnText,
        }
      : kind === "info"
        ? {
            bg: d.infoBg,
            border: d.infoBorder,
            icon: d.infoIcon,
            text: d.infoText,
          }
        : { bg: d.okBg, border: d.okBorder, icon: d.okIcon, text: d.okText };
  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: c.bg,
          borderColor: c.border,
          flexDirection: isRTL ? "row-reverse" : "row",
          alignItems: kind === "ok" ? "center" : "flex-start",
        },
      ]}
    >
      <Icon symbol={icon} size={kind === "ok" ? 20 : 19} color={c.icon} />
      <Text
        style={[
          kind === "ok" ? styles.bannerTextOk : styles.bannerText,
          { color: c.text, textAlign: isRTL ? "right" : "left" },
          isRTL ? { marginRight: 10 } : { marginLeft: 10 },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

/** 52px teal primary button, optional spinner state ("Signing you in…"). */
export function PrimaryButton({
  label,
  onPress,
  loading,
  spinnerLabel,
  disabled,
}: {
  label: string;
  onPress?: () => void;
  loading?: boolean;
  spinnerLabel?: string;
  disabled?: boolean;
}) {
  const d = useDesign();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.primary,
        {
          backgroundColor: d.buttonBottom,
          opacity: disabled ? 0.5 : 1,
        },
        pressed ? { transform: [{ scale: 0.98 }] } : null,
      ]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={[d.buttonTop, d.buttonBottom]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: BUTTON_RADIUS }]}
      />
      {loading && spinnerLabel ? (
        <>
          <Spinner />
          <Text style={[styles.primaryLabel, { marginLeft: 10 }]}>
            {spinnerLabel}
          </Text>
        </>
      ) : loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={styles.primaryLabel}>{label}</Text>
      )}
    </Pressable>
  );
}

/** 22px ring: faint track + white arc, rotating. */
export function Spinner({ size = 22 }: { size?: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, []);
  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2.5,
        borderColor: "#7FBFBB",
        borderTopColor: "#FFFFFF",
        transform: [{ rotate }],
      }}
    />
  );
}

type FieldProps = TextInputProps & {
  label: string;
  icon: MaterialSymbolName;
  secureToggle?: boolean;
};

/** Labelled 52px field: leading icon, optional show/hide eye (eye-off = hidden). */
export function AuthField({
  label,
  icon,
  secureToggle,
  style,
  ...rest
}: FieldProps) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View>
      <Text
        style={[
          styles.fieldLabel,
          { color: d.ink, textAlign: isRTL ? "right" : "left" },
        ]}
      >
        {label}
      </Text>
      <View
        style={[
          styles.fieldWrap,
          {
            borderColor: focused ? d.teal : d.border,
            backgroundColor: d.surface,
            flexDirection: isRTL ? "row-reverse" : "row",
          },
        ]}
      >
        <Icon symbol={icon} size="medium" tone="secondary" />
        <TextInput
          placeholderTextColor={d.muted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          secureTextEntry={secureToggle ? hidden : rest.secureTextEntry}
          style={[
            styles.fieldInput,
            { color: d.ink, textAlign: isRTL ? "right" : "left" },
            style,
          ]}
          {...rest}
        />
        {secureToggle && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityRole="button"
          >
            <Icon
              symbol={hidden ? "visibilityOff" : "visibility"}
              size="medium"
              tone="secondary"
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** 12px Plex Sans/Mono link-style text button, e.g. "Back to login". */
export function LinkText({
  label,
  onPress,
  muted,
}: {
  label: string;
  onPress?: () => void;
  muted?: boolean;
}) {
  const d = useDesign();
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button">
      <Text
        style={{
          ...textStyle("body", "semibold"),
          color: muted ? d.muted : d.teal,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerRow: { height: 56, alignItems: "center", paddingHorizontal: 17 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { flex: 1, ...textStyle("h3"), fontSize: 20, lineHeight: 26 },

  stepRow: { alignItems: "center", height: 16, gap: 8 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  stepLabel: { ...textStyle("bodySmall", "medium", "mono") },
  title: { ...textStyle("h1"), fontSize: 30, lineHeight: 38 },
  subtitle: { ...textStyle("bodyLarge", "regular"), marginTop: 8 },
  box: {
    minWidth: 0,
    flex: 1,
    borderRadius: 14,
    textAlign: "center",
    fontFamily: F.monoSemi,
    padding: 0,
  },
  banner: {
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 13,
  },
  bannerText: { flex: 1, ...textStyle("label", "regular") },
  bannerTextOk: { flex: 1, ...textStyle("body", "medium") },
  primary: {
    height: 56,
    borderRadius: BUTTON_RADIUS,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryLabel: { ...textStyle("bodyLarge", "semibold"), color: "#FFFFFF" },
  fieldLabel: { ...textStyle("label", "semibold"), marginBottom: 6 },
  fieldWrap: {
    height: 56,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: "center",
    paddingHorizontal: 14,
  },
  fieldInput: {
    flex: 1,
    height: "100%",
    ...inputStyle("bodyLarge", "regular"),
    marginHorizontal: 10,
    paddingVertical: 0,
  },
});
