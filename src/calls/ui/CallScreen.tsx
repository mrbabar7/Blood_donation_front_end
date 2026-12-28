import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppText from "../../components/AppText";
import { LargeButton } from "../../components/DesignKit";
import Icon from "../../components/Icon";
import UserAvatar from "../../components/UserAvatar";
import { useReduceMotion } from "../../hooks/useReduceMotion";
import { useShownName } from "../../hooks/useShownName";
import { useCallText, type CallTextKey } from "../../i18n/callTranslations";
import { openAppSettings } from "../../services/permissionService";
import { useDesign } from "../../theme/redesign";
import { calls } from "..";
import { canCallAgain, closesItself, type CallEndReason, type CurrentCall } from "../types";
import { useCallClock } from "./useCallClock";

type IconName = React.ComponentProps<typeof Icon>["name"];
const CLOSE_AFTER_MS = 1800;
const NO_BODY: CallEndReason[] = ["ended", "cancelled", "over", "elsewhere"];
const END_ICON: Partial<Record<CallEndReason, IconName>> = {
  microphone: "mic-off-outline", offline: "cloud-offline-outline", connection_lost: "cloud-offline-outline", not_connected: "cloud-offline-outline",
};

/** Every call looks the same here, whoever it is with. The incoming call screen is native (modules/incoming-calls). */
export default function CallScreen({ call, onMinimize }: { call: CurrentCall; onMinimize: () => void }) {
  const d = useDesign();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useCallText();
  const shownName = useShownName();
  const { height } = useWindowDimensions();
  const short = height < 640;
  const clock = useCallClock(call);
  const support = call.kind === "support";
  const name = shownName(call.peer.name) || (support ? t("supportTeam") : "");
  const { phase, end } = call;
  const over = phase === "ended" ? end : null;
  const row = isRTL ? "row-reverse" : "row";

  // Nothing to decide: gives the app back after a moment
  const again = !!over && canCallAgain(over) && !closesItself(over) && call.role === "caller";
  useEffect(() => {
    if (!over || !closesItself(over)) return;
    const timer = setTimeout(calls.close, CLOSE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [over]);

  const status = phase === "ended" ? t(`end_${over ?? "ended"}` as CallTextKey, { name }) : phase === "active" ? clock : t(phase);
  const supportOver = support && !!over && ["no_agents", "support_off", "no_answer"].includes(over);
  const body = !over ? "" : supportOver ? t(call.chat ? "end_support_body" : "end_support_later")
    : over === "ended" ? (call.seconds ? clock : "")
      : NO_BODY.includes(over) ? "" : t(`end_${over}_body` as CallTextKey, { name });

  const callAgain = () => {
    calls.close();
    if (support) void calls.callSupport(t("supportTeam"), call.chat);
    else void calls.callPerson({ requestId: call.requestId, person: call.peer });
  };
  const openChat = () => {
    calls.close();
    router.navigate({ pathname: "/help-center", params: { chat: "1", at: String(Date.now()) } } as any);
  };
  type Action = { label: string; onPress: () => void };
  const actions: Action[] = !over || closesItself(over) ? [] : [
    ...(over === "microphone" ? [{ label: t("openSettings"), onPress: () => { calls.close(); openAppSettings(); } }] : []),
    ...(supportOver && call.chat ? [{ label: t("openChat"), onPress: openChat }] : []),
    ...(again ? [{ label: t("callAgain"), onPress: callAgain }] : []),
    { label: t("close"), onPress: calls.close },
  ].slice(0, 2);

  const size = short ? 104 : 132;
  const gap = short ? 14 : 22;
  const waiting = ["calling", "ringing", "connecting", "reconnecting"].includes(phase);
  const problem = !!over && !closesItself(over);

  return (
    <LinearGradient
      testID={`call-${over ?? phase}`}
      colors={[d.glow, d.canvas]}
      locations={[0, 0.5]}
      style={[styles.screen, { backgroundColor: d.canvas, paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) + (short ? 8 : 24) }]}
      accessibilityViewIsModal
    >
      <View style={[styles.top, { flexDirection: row }]}>
        <View style={styles.topSide}>
          {!over ? (
            <Pressable onPress={onMinimize} style={styles.topSide} accessibilityRole="button" accessibilityLabel={t("minimize")}>
              <Icon name="chevron-down" size={26} color={d.text2} />
            </Pressable>
          ) : null}
        </View>
        <AppText variant="body" weight="medium" style={{ flex: 1, textAlign: "center", color: d.text2 }}>
          {t(support ? "supportCall" : "voiceCall")}
        </AppText>
        <View style={styles.topSide} />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.middle} showsVerticalScrollIndicator={false}>
        <Rings size={size} gap={gap} on={waiting}>
          {problem && END_ICON[over] ? (
            <View style={[styles.face, { width: size, height: size, borderRadius: size / 2, backgroundColor: d.warnBg }]}>
              <Icon name={END_ICON[over]!} size={size * 0.42} color={d.warnIcon} />
            </View>
          ) : support ? (
            <View style={[styles.face, { width: size, height: size, borderRadius: size / 2, backgroundColor: d.surface }]}>
              <Icon name="headset-outline" size={size * 0.46} color={d.teal} />
            </View>
          ) : (
            <UserAvatar name={call.peer.name} uri={call.peer.photo} size={size} />
          )}
        </Rings>
        {name ? (
          <AppText testID="call-name" variant="h1" accessibilityRole="header" numberOfLines={2} style={[styles.center, { color: d.ink, marginTop: short ? 12 : 24 }]}>
            {name}
          </AppText>
        ) : null}
        <View accessibilityLiveRegion={phase === "active" ? "none" : "polite"} style={{ alignItems: "center", marginTop: 8 }}>
          {phase === "active" || phase === "reconnecting" ? (
            <View style={[styles.pill, { flexDirection: row, backgroundColor: phase === "active" ? d.tealTint : d.warnBg }]}>
              <Icon name={phase === "active" ? "call" : "cloud-offline-outline"} size={16} color={phase === "active" ? d.teal : d.warnIcon} />
              <AppText testID="call-status" variant="bodyLarge" weight="semibold" style={{ color: phase === "active" ? d.teal : d.warnText, fontVariant: ["tabular-nums"] }}>
                {status}
              </AppText>
            </View>
          ) : (
            <AppText testID="call-status" variant={problem ? "h3" : "bodyLarge"} style={[styles.center, { color: problem ? d.ink : d.text2 }]}>{status}</AppText>
          )}
          {body || phase === "reconnecting" ? (
            <AppText variant="body" style={[styles.center, styles.body, { color: d.text2 }]}>{body || t("reconnectingBody")}</AppText>
          ) : null}
          {phase === "active" && (call.silent || call.peerMuted) ? (
            <View accessibilityLiveRegion="polite" style={[styles.notice, { flexDirection: row, backgroundColor: d.surface, borderColor: d.border }]}>
              <Icon name={call.peerMuted ? "mic-off-outline" : "volume-mute-outline"} size={18} color={d.warnIcon} />
              <AppText variant="label" weight="medium" style={{ color: d.text2, flexShrink: 1 }}>{t(call.peerMuted ? "peerMuted" : "silent", { name })}</AppText>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {over ? (
        <View style={{ gap: 6, minHeight: 104, justifyContent: "flex-end" }}>
          {actions.map((a, i) => i === 0
            ? <LargeButton key={a.label} label={a.label} onPress={a.onPress} />
            : (
              <Pressable key={a.label} onPress={a.onPress} accessibilityRole="button" style={({ pressed }) => [styles.second, { opacity: pressed ? 0.6 : 1 }]}>
                <AppText variant="button" style={{ color: d.teal }}>{a.label}</AppText>
              </Pressable>
            ))}
        </View>
      ) : (
        <View style={[styles.controls, { flexDirection: row }]}>
          <Round icon={call.muted ? "mic-off-outline" : "mic-outline"} label={t(call.muted ? "unmute" : "mute")} on={call.muted} onPress={() => calls.mute(!call.muted)} />
          <Round icon="volume-high-outline" label={t("speaker")} on={call.speaker} onPress={() => calls.speaker(!call.speaker)} />
          <Round icon="call" label={t(phase === "calling" || phase === "ringing" ? "cancelCall" : "endCall")} danger onPress={calls.hangUp} />
        </View>
      )}
    </LinearGradient>
  );
}

/** Two rings around the picture that breathe slowly until the two are talking. */
function Rings({ size, gap, on, children }: { size: number; gap: number; on: boolean; children: React.ReactNode }) {
  const d = useDesign();
  const beat = useRef(new Animated.Value(0)).current;
  const still = useReduceMotion();
  useEffect(() => {
    if (!on || still) return beat.setValue(0);
    const ease = { duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([Animated.timing(beat, { toValue: 1, ...ease }), Animated.timing(beat, { toValue: 0, ...ease })]));
    loop.start();
    return () => loop.stop();
  }, [on, still, beat]);
  const box = size + 4 * gap;
  return (
    <View style={{ width: box, height: box, alignItems: "center", justifyContent: "center" }}>
      {on ? [1, 2].map((n) => (
        <Animated.View
          key={n}
          pointerEvents="none"
          style={[styles.ring, { inset: (2 - n) * gap, borderColor: d.teal, opacity: n === 1 ? 0.5 : 0.3, transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + 0.03 * n] }) }] }]}
        />
      )) : null}
      {children}
    </View>
  );
}

function Round({ icon, label, on, danger, onPress }: { icon: IconName; label: string; on?: boolean; danger?: boolean; onPress: () => void }) {
  const d = useDesign();
  // The same red in dark mode, so the white symbol stays clear
  const face = danger ? "#C4223B" : on ? d.teal : d.surface;
  return (
    <View style={styles.control}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={on === undefined ? undefined : { selected: on }}
        style={({ pressed }) => [styles.round, { backgroundColor: face, borderColor: danger || on ? face : d.border, opacity: pressed ? 0.75 : 1 }]}
      >
        <Icon name={icon} size={28} color={danger ? "#FFFFFF" : on ? d.surface : d.ink} style={danger ? { transform: [{ rotate: "135deg" }] } : undefined} />
      </Pressable>
      <AppText variant="label" weight="medium" importantForAccessibility="no" style={{ color: d.text2, textAlign: "center" }}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20 },
  top: { alignItems: "center", minHeight: 44 },
  topSide: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  middle: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 12 },
  face: { alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", borderWidth: 2, borderRadius: 400 },
  center: { textAlign: "center" },
  body: { marginTop: 8, maxWidth: 320 },
  pill: { alignItems: "center", gap: 8, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 7 },
  notice: { alignItems: "center", gap: 8, marginTop: 14, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9, maxWidth: 320 },
  second: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  controls: { justifyContent: "center", gap: 12, minHeight: 104 },
  control: { flex: 1, maxWidth: 104, alignItems: "center", gap: 8 },
  round: { width: 70, height: 70, borderRadius: 35, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
