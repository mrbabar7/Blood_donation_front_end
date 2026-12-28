// The app's text field: the label sits inside and moves up once the field is used, the outline
// shows focus and errors, and a problem is explained right under it.
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { useLanguage } from "../context/LanguageContext";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { useDesign } from "../theme/redesign";
import { MAX_FONT_SCALE, inputStyle, textStyle, urduLineHeight } from "../theme/typography";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";

const HEIGHT = 60;
/** The label at the top is this much smaller than in the empty field (12 instead of 16). */
const SMALL = 0.75;
/** A longer label, such as a whole question, would be cut in the box and stands above it. */
const LONGEST = 32;

export type FieldProps = TextInputProps & {
  label: string;
  error?: string | false | null;
  /** Marked as wrong without a text of its own, when a notice above explains it. */
  invalid?: boolean;
  /** Under the field while there is no error. */
  hint?: string;
  icon?: MaterialSymbolName;
  /** Before what is typed, like "+92"; a number reads left to right in Urdu too. */
  prefix?: string;
  /** A password: hidden, with a button that shows it. */
  secureToggle?: boolean;
  /** Shows how much of `maxLength` is used. */
  counter?: boolean;
  ref?: React.Ref<TextInput>;
};

export default function Field({ label, error, invalid = !!error, hint, icon, prefix, secureToggle = false, counter = false, style, multiline, editable = true, value, defaultValue, placeholder, onFocus, onBlur, ref, ...rest }: FieldProps) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const still = useReduceMotion();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const input = useRef<TextInput>(null);

  const above = label.length > LONGEST;
  const up = above || focused || !!value || !!defaultValue || !!prefix;
  const lift = useRef(new Animated.Value(up ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(lift, { toValue: up ? 1 : 0, duration: still ? 0 : 160, useNativeDriver: true }).start();
  }, [up, still, lift]);

  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const tone = invalid ? d.red : focused ? d.teal : d.muted;
  const labelHeight = urduLineHeight(24, isRTL);
  const room = above ? (multiline ? 10 : 0) : isRTL ? 26 : 22; // the small label above what is typed
  return (
    <View>
      {above ? <AppText variant="label" weight="medium" importantForAccessibility="no" accessibilityElementsHidden style={[styles.above, { color: d.text2, textAlign: align }]}>{label}</AppText> : null}
      <Pressable
        accessible={false}
        disabled={!editable}
        onPress={() => input.current?.focus()}
        style={[styles.box, { flexDirection: row, backgroundColor: editable ? d.surface : d.divider, borderColor: invalid ? d.red : focused ? d.teal : editable ? d.field : d.border, borderWidth: invalid || focused ? 2 : 1, paddingHorizontal: invalid || focused ? 15 : 16 }, multiline && styles.tall]}
      >
        {icon ? <View style={{ marginTop: multiline ? 16 : 0 }}><Icon symbol={icon} size={22} color={tone} /></View> : null}
        <View style={{ flex: 1, alignSelf: "stretch", flexDirection: prefix ? "row" : row, alignItems: multiline ? "stretch" : "center" }}>
          {prefix ? <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prefix, { color: d.text2, paddingTop: room }]}>{`\u200E${prefix}`}</Text> : null}
          <TextInput
            accessibilityLabel={label}
            {...rest}
            ref={(node) => {
              input.current = node;
              if (typeof ref === "function") return ref(node);
              if (ref) ref.current = node;
            }}
            value={value}
            defaultValue={defaultValue}
            multiline={multiline}
            editable={editable}
            // The label stands where the example would, until the field is used
            placeholder={up ? placeholder : undefined}
            placeholderTextColor={d.muted}
            cursorColor={d.teal}
            selectionColor={d.teal}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            textAlignVertical={multiline ? "top" : "center"}
            style={[styles.input, { color: editable ? d.ink : d.muted, textAlign: prefix ? "left" : align, paddingTop: multiline ? room + 6 : room }, multiline && styles.inputTall, style]}
            {...(secureToggle && { secureTextEntry: hidden, autoCapitalize: "none" as const, autoCorrect: false })}
          />
          {above ? null : <Animated.View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[
              styles.label,
              {
                top: (HEIGHT - 2 - labelHeight) / 2,
                transformOrigin: isRTL ? "right top" : "left top",
                transform: [
                  { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, 6 - (HEIGHT - 2 - labelHeight) / 2] }) },
                  { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, SMALL] }) },
                ],
              },
            ]}
          >
            <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.labelText, { color: tone, lineHeight: labelHeight, textAlign: align }]}>{label}</Text>
          </Animated.View>}
        </View>
        {secureToggle ? (
          <Pressable onPress={() => setHidden((h) => !h)} accessibilityRole="button" accessibilityLabel={t(hidden ? "showPassword" : "hidePassword")} style={[styles.eye, isRTL ? { marginLeft: -12 } : { marginRight: -12 }]}>
            <Icon symbol={hidden ? "visibility" : "visibilityOff"} size={22} color={d.text2} />
          </Pressable>
        ) : null}
      </Pressable>
      {error || hint || counter ? (
        <View style={[styles.under, { flexDirection: row }]}>
          {error ? <View style={{ marginTop: 1 }}><Icon name="alert-circle-outline" size={16} color={d.red} /></View> : null}
          <AppText variant="label" accessibilityRole={error ? "alert" : undefined} style={{ flex: 1, color: error ? d.red : d.muted, textAlign: align }}>{error || hint || ""}</AppText>
          {counter && rest.maxLength ? <AppText variant="label" style={{ color: d.muted }}>{`${(value ?? "").length}/${rest.maxLength}`}</AppText> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: HEIGHT, borderRadius: 16, alignItems: "center", gap: 12 },
  tall: { height: undefined, minHeight: 124, alignItems: "flex-start" },
  input: { ...inputStyle("bodyLarge", "medium"), flex: 1, alignSelf: "stretch", minWidth: 0, paddingHorizontal: 0, paddingBottom: 0, includeFontPadding: false },
  inputTall: { minHeight: 122, maxHeight: 220, paddingBottom: 12 },
  prefix: { ...inputStyle("bodyLarge", "semibold"), marginRight: 8, includeFontPadding: false },
  above: { marginBottom: 6, paddingHorizontal: 4 },
  label: { position: "absolute", left: 0, right: 0 },
  labelText: { ...textStyle("bodyLarge", "medium"), includeFontPadding: false },
  eye: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  under: { gap: 6, marginTop: 6, paddingHorizontal: 4, alignItems: "flex-start" },
});
