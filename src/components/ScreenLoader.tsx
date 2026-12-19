import React from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useAppTheme } from "../theme/ThemeContext";

// Full-screen, centred loading state. Replaces the plain "Loading.." text
// that used to sit at the extreme top-left of a screen while data fetched.
export default function ScreenLoader() {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <ActivityIndicator size="large" color={theme.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
});
