import React from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useAppTheme } from "../theme/ThemeContext";

// Full-screen, centred loading state, for the moments when it is not known yet which screen to
// show (signed in or not, donor or seeker). A screen that is known shows its header and Skeletons.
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
