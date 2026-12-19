// import React, { useState } from "react";
// import { View, TextInput, Text, StyleSheet, TextInputProps } from "react-native";
// import { useAppTheme } from "../theme/ThemeContext";
// import { radii, typography } from "../theme/tokens";

// // `elevated` is opt-in (default off) so every existing <Input> renders exactly as before.
// type Props = TextInputProps & { label: string; error?: string; elevated?: boolean };

// export default function Input({ label, error, elevated, ...rest }: Props) {
//   const { theme } = useAppTheme();
//   const [focused, setFocused] = useState(false);
//   return (
//     <View style={{ marginBottom: 18 }}>
//       <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text>
//       <View
//         style={[
//           styles.inputWrap,
//           {
//             borderColor: error ? theme.accent : focused ? theme.primary : theme.border,
//             backgroundColor: theme.surface,
//           },
//           elevated && styles.elevated,
//           focused && !error && { ...styles.focusGlow, shadowColor: theme.primary },
//         ]}
//       >
//         <TextInput
//           placeholderTextColor={theme.textSecondary}
//           onFocus={() => setFocused(true)}
//           onBlur={() => setFocused(false)}
//           style={[styles.input, { color: theme.textPrimary }]}
//           {...rest}
//         />
//       </View>
//       {!!error && <Text style={[styles.error, { color: theme.accent }]}>{error}</Text>}
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   label: { ...typography.label, marginBottom: 6, textTransform: "uppercase" },
//   inputWrap: {
//     height: 52,
//     borderWidth: 1.5,
//     borderRadius: radii.md,
//     justifyContent: "center",
//   },
//   // Same elevation value as focusGlow on purpose: on Android, toggling
//   // `elevation` from 0 to 2 when a field gains focus re-layers the view and
//   // shows up as a flash, so elevated inputs already sit at 2.
//   elevated: {
//     shadowColor: "#0B1220",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.08,
//     shadowRadius: 5,
//     elevation: 2,
//   },
//   focusGlow: {
//     shadowOffset: { width: 0, height: 0 },
//     shadowOpacity: 0.18,
//     shadowRadius: 6,
//     elevation: 2,
//   },
//   input: {
//     height: "100%",
//     paddingHorizontal: 16,
//     fontSize: 15,
//   },
//   error: { ...typography.caption, marginTop: 4 },
// });

import React, { useState, forwardRef, memo, useCallback } from "react";
import {
  View,
  TextInput,
  Text,
  StyleSheet,
  TextInputProps,
} from "react-native";
import { useAppTheme } from "../theme/ThemeContext";
import { radii, typography } from "../theme/tokens";
import { inputScale } from "../theme/typography";

type Props = TextInputProps & {
  label: string;
  error?: string;
  elevated?: boolean;
};

const Input = memo(
  forwardRef<TextInput, Props>(
    ({ label, error, elevated, onFocus, onBlur, style, ...rest }, ref) => {
      const { theme } = useAppTheme();
      const [focused, setFocused] = useState(false);

      const handleFocus = useCallback(
        (e: any) => {
          setFocused(true);
          if (onFocus) onFocus(e);
        },
        [onFocus],
      );

      const handleBlur = useCallback(
        (e: any) => {
          setFocused(false);
          if (onBlur) onBlur(e);
        },
        [onBlur],
      );

      return (
        <View style={styles.container}>
          {!!label && (
            <Text style={[styles.label, { color: theme.textSecondary }]}>
              {label}
            </Text>
          )}
          <View
            style={[
              styles.inputWrap,
              {
                borderColor: error
                  ? theme.accent
                  : focused
                    ? theme.primary
                    : theme.border,
                backgroundColor: theme.surface,
              },
              elevated && styles.elevated,
            ]}
          >
            <TextInput
              ref={ref}
              placeholderTextColor={theme.textSecondary}
              onFocus={handleFocus}
              onBlur={handleBlur}
              style={[styles.input, { color: theme.textPrimary }, style]}
              {...rest}
            />
          </View>
          {!!error && (
            <Text style={[styles.error, { color: theme.accent }]}>{error}</Text>
          )}
        </View>
      );
    },
  ),
);

Input.displayName = "Input";

export default Input;

const styles = StyleSheet.create({
  container: {
    marginBottom: 18,
  },
  label: {
    ...typography.label,
    marginBottom: 6,
    textTransform: "uppercase",
  },
  inputWrap: {
    height: 56,
    borderWidth: 1.5,
    borderRadius: radii.md,
    justifyContent: "center",
  },
  elevated: {
    shadowColor: "#0B1220",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  input: {
    height: "100%",
    paddingHorizontal: 16,
    ...inputScale("bodyLarge"),
  },
  error: {
    ...typography.caption,
    marginTop: 4,
  },
});
