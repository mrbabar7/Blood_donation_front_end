import React, { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import { inputStyle } from "../theme/typography";
import AppText from "./AppText";

/** A field for a longer text. With `max` it stops there and shows how much is used. */
export default function TextBox({ label, value, onChangeText, placeholder, max, error, disabled, autoFocus, testID }: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  max?: number;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  testID?: string;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <AppText variant="label" weight="semibold" style={{ color: d.ink, textAlign: align, marginBottom: 7 }}>{label}</AppText>
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={d.muted}
        maxLength={max}
        editable={!disabled}
        autoFocus={autoFocus}
        multiline
        textAlignVertical="top"
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, { color: d.ink, textAlign: align, backgroundColor: d.surface, borderColor: error ? d.red : focused ? d.teal : d.border }]}
      />
      {error || max ? (
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 10, marginTop: 4 }}>
          <AppText variant="bodySmall" accessibilityRole={error ? "alert" : undefined} style={{ flex: 1, color: d.red, textAlign: align }}>{error ?? ""}</AppText>
          {max ? <AppText variant="bodySmall" style={{ color: d.muted }}>{`${value.length}/${max}`}</AppText> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { ...inputStyle("body"), minHeight: 132, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
});
