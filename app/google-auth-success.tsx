import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { textStyle, textScale } from "../src/theme/typography";

export default function GoogleAuthSuccessScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#D32F2F" style={styles.loader} />
        <Text style={styles.title}>Completing Google Sign-In</Text>
        <Text style={styles.subtitle}>
          Please wait while we securely complete your sign-in and prepare your
          account.
        </Text>
        {/* Footer */}
        <Text style={styles.footer}>Connecting donors. Saving lives.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },

  loader: {
    marginBottom: 22,
  },
  title: {
    ...textStyle("h2"),
    color: "#202124",
    textAlign: "center",
    marginBottom: 12,
  },
  subtitle: {
    ...textScale("bodyLarge"),
    color: "#666666",
    textAlign: "center",
    maxWidth: 310,
  },
  footer: {
    position: "absolute",
    bottom: 30,
    ...textScale("label"),
    color: "#888888",
    textAlign: "center",
  },
});
