import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, Pressable, Animated, BackHandler, Keyboard } from "react-native";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { palette } from "../theme/tokens";
import { useLanguage } from "../context/LanguageContext";
import { useIncomingCall } from "../context/SocketContext";
import { startRingtone, stopRingtone } from "../services/ringtoneService";
import { textStyle, sansWeight } from "../theme/typography";
import Icon from "./Icon";

// ============================================================================
// REQUIREMENT 1.1 — Foreground incoming call ringtone & overlay screen.
//
// Mounted once, at the root of the app (see app/_layout.tsx), inside
// SocketProvider. Whenever SocketContext sets an `incomingCall` (a
// call:invite arrived and react-native-callkeep's native UI isn't available
// — see SocketContext.tsx), this renders full-screen over whatever else is
// on screen, immediately starts the looping ringtone, and shows the caller's
// details with explicit Accept/Decline actions. The ringtone stops the
// instant `incomingCall` goes back to null, for every reason that can
// happen: Accept, Decline, the caller hanging up first, or the 45s ring
// timeout — all handled centrally in SocketContext.tsx, so this component
// only needs to react to the one piece of state.
// ============================================================================

export default function IncomingCallOverlay() {
  const { t } = useLanguage();
  const { incomingCall, acceptIncomingCall, declineIncomingCall } = useIncomingCall();
  const ring = useRef(new Animated.Value(1)).current;
  const loopRef = useRef<Animated.CompositeAnimation | null>(null);

  // Ringtone lifecycle — tied directly to whether there's a call to ring
  // for, nothing more. This is the single source of truth for "is the
  // ringtone playing right now", so there's no path where it can be left
  // running by accident.
  useEffect(() => {
    if (incomingCall) {
      startRingtone();
    } else {
      stopRingtone();
    }
    return () => stopRingtone();
  }, [incomingCall]);

  useEffect(() => {
    if (!incomingCall) return;
    loopRef.current = Animated.loop(
      Animated.sequence([
        Animated.timing(ring, { toValue: 1.12, duration: 700, useNativeDriver: true }),
        Animated.timing(ring, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loopRef.current.start();
    return () => {
      loopRef.current?.stop();
      ring.setValue(1);
    };
  }, [incomingCall]);

  // Rendered as a plain absolutely-positioned view at the root instead of a
  // React Native <Modal>: a Modal is its own native window, and tearing it
  // down in the same tick Accept navigates to the call screen could leave the
  // freshly pushed call screen hidden/unreachable behind it. As an in-tree
  // view it disappears instantly with no native dismissal to race against.
  // While it's up: swallow Android's hardware back (so it can't pop a screen
  // hidden underneath) and close any open keyboard (it would otherwise sit
  // above this view, e.g. when the callee is typing in Chat).
  useEffect(() => {
    if (!incomingCall) return;
    Keyboard.dismiss();
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [!!incomingCall]);

  if (!incomingCall) return null;

  const initial = incomingCall.fromName ? incomingCall.fromName.charAt(0).toUpperCase() : "?";

  return (
    <View style={styles.root} pointerEvents="auto">
      <StatusBar style="light" />
      <LinearGradient colors={["#0C1117", "#111725", "#191F37", "#253161"]} style={styles.container}>
        <Text style={styles.callKind}>{t("incomingVoiceCallLabel")}</Text>

        <Animated.View style={[styles.avatarRing, { transform: [{ scale: ring }] }]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
        </Animated.View>

        <Text style={styles.name}>{incomingCall.fromName || t("yourMatch")}</Text>
        <Text style={styles.subtitle}>{t("incomingCallTitle")}</Text>

        <View style={styles.actions}>
          <View style={styles.actionCol}>
            <Pressable
              onPress={declineIncomingCall}
              accessibilityLabel={t("declineLabel")}
              style={[styles.actionBtn, { backgroundColor: "#E11D48" }]}
            >
              <Icon name="call" size="large" tone="white" style={{ transform: [{ rotate: "135deg" }] }} />
            </Pressable>
            <Text style={styles.actionLabel}>{t("declineLabel")}</Text>
          </View>

          <View style={styles.actionCol}>
            <Pressable
              onPress={acceptIncomingCall}
              accessibilityLabel={t("acceptLabel")}
              style={[styles.actionBtn, { backgroundColor: "#1FAE6B" }]}
            >
              <Icon name="call" size="large" tone="white" />
            </Pressable>
            <Text style={styles.actionLabel}>{t("acceptLabel")}</Text>
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  // Above every screen (tabs, chat, modals-as-screens) at the root.
  root: { ...StyleSheet.absoluteFillObject, zIndex: 9999, elevation: 9999 },
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  callKind: {
    color: "rgba(255,255,255,0.75)",
    position: "absolute",
    top: 90,
    ...textStyle("label", "bold"),
    textTransform: "uppercase",
  },
  avatarRing: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.35)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#fff", fontSize: 32, fontFamily: sansWeight("bold") },
  name: { color: "#fff", ...textStyle("h2"), marginBottom: 6 },
  subtitle: { color: "rgba(255,255,255,0.75)", marginBottom: 20 },
  actions: {
    flexDirection: "row",
    gap: 56,
    position: "absolute",
    bottom: 90,
  },
  actionCol: { alignItems: "center" },
  actionBtn: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  actionLabel: { color: "#fff", ...textStyle("bodySmall", "bold"), marginTop: 8 },
});
