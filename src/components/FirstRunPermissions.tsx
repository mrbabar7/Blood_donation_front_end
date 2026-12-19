import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import Button from "./Button";
import {
  PermissionState,
  PermissionType,
  checkAndRequestPermission,
  getApplicablePermissions,
  getPermissionStatus,
  onAppForeground,
  openAppSettings,
  setHasAskedPermissions,
} from "../services/permissionService";
import type { TranslationKey } from "../i18n/translations";
import { textStyle } from "../theme/typography";
import GradientTile from "./GradientTile";
import Icon from "./Icon";

type Meta = {
  icon: keyof typeof Ionicons.glyphMap;
  title: TranslationKey;
  why: TranslationKey;
  limited: TranslationKey;
};

const META: Record<PermissionType, Meta> = {
  notifications: { icon: "notifications-outline", title: "permNotifTitle", why: "permNotifWhy", limited: "permNotifLimited" },
  location: { icon: "location-outline", title: "permLocTitle", why: "permLocWhy", limited: "permLocLimited" },
  camera: { icon: "camera-outline", title: "permCamTitle", why: "permCamWhy", limited: "permCamLimited" },
  microphone: { icon: "mic-outline", title: "permMicTitle", why: "permMicWhy", limited: "permMicLimited" },
  photos: { icon: "images-outline", title: "permPhotosTitle", why: "permPhotosWhy", limited: "permPhotosLimited" },
};

type Phase = "loading" | "intro" | "step" | "done";

/**
 * First-launch permission flow, shown over the splash screen once.
 * - Only asks for permissions that are applicable on this platform/build and
 *   not already granted (so "Step n of N" is always accurate).
 * - One system prompt at a time, each preceded by a plain-language reason.
 * - Never dead-ends: every step can be skipped, denied/blocked states offer
 *   Try Again / Open Settings, and onDone() is always called exactly once.
 */
export default function FirstRunPermissions({ onDone }: { onDone: () => void }) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();

  const [phase, setPhase] = useState<Phase>("loading");
  const [steps, setSteps] = useState<PermissionType[]>([]);
  const [idx, setIdx] = useState(0);
  const [result, setResult] = useState<PermissionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [allGranted, setAllGranted] = useState(true);

  const finishedRef = useRef(false);
  // Keep the latest callback without making effects depend on its identity.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const grantedRef = useRef<Set<PermissionType>>(new Set());
  const stepsRef = useRef<PermissionType[]>([]);
  const idxRef = useRef(0);
  const phaseRef = useRef<Phase>("loading");
  phaseRef.current = phase;
  idxRef.current = idx;
  stepsRef.current = steps;

  const finish = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    await setHasAskedPermissions();
    onDoneRef.current();
  }, []);

  // Work out which permissions are actually needed.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const needed: PermissionType[] = [];
        for (const p of getApplicablePermissions()) {
          if ((await getPermissionStatus(p)) !== "granted") needed.push(p);
        }
        if (cancelled) return;
        if (needed.length === 0) {
          finish();
          return;
        }
        setSteps(needed);
        setPhase("intro");
      } catch {
        if (!cancelled) finish();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [finish]);

  const advance = useCallback(() => {
    setResult(null);
    if (idxRef.current + 1 < stepsRef.current.length) {
      setIdx(idxRef.current + 1);
    } else {
      setAllGranted(stepsRef.current.every((p) => grantedRef.current.has(p)));
      setPhase("done");
    }
  }, []);

  // On entering a step, reflect a pre-existing blocked state, or skip if it
  // was granted in the meantime.
  useEffect(() => {
    if (phase !== "step") return;
    const type = steps[idx];
    if (!type) return;
    let cancelled = false;
    getPermissionStatus(type).then((s) => {
      if (cancelled) return;
      if (s === "granted") {
        grantedRef.current.add(type);
        advance();
      } else if (s === "unavailable") {
        advance();
      } else if (s === "blocked") {
        setResult("blocked");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [phase, idx, steps, advance]);

  // Coming back from system Settings: re-check the current step.
  useEffect(() => {
    return onAppForeground(async () => {
      if (phaseRef.current !== "step") return;
      const type = stepsRef.current[idxRef.current];
      if (!type) return;
      if ((await getPermissionStatus(type)) === "granted") {
        grantedRef.current.add(type);
        advance();
      }
    });
  }, [advance]);

  // Success screen: auto-continue only when everything was granted, so the
  // user is never held up; otherwise they get a Continue button.
  useEffect(() => {
    if (phase !== "done" || !allGranted) return;
    const timer = setTimeout(finish, 1400);
    return () => clearTimeout(timer);
  }, [phase, allGranted, finish]);

  const onAllow = async () => {
    const type = steps[idx];
    if (!type || busy) return;
    setBusy(true);
    let state: PermissionState = "unavailable";
    try {
      state = await checkAndRequestPermission(type);
    } catch {}
    setBusy(false);
    if (state === "granted") {
      grantedRef.current.add(type);
      setTimeout(advance, 250);
    } else if (state === "unavailable") {
      advance();
    } else {
      setResult(state); // denied | blocked | undetermined
    }
  };

  const align = isRTL ? ("right" as const) : ("left" as const);
  const step = steps[idx];
  const meta = step ? META[step] : null;
  const showRetry = result === "denied" || result === "undetermined";
  const showSettings = result === "blocked";

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      <View style={[styles.scrim, { backgroundColor: d.scrim }]}>
        {phase !== "loading" && (
          <View
            style={[
              styles.sheet,
              { backgroundColor: d.surface, paddingBottom: Math.max(24, insets.bottom + 16) },
            ]}
          >
            {phase === "intro" && (
              <>
                <View style={styles.badge}>
                  <GradientTile kind="teal" size={56}><Icon name="heart-outline" size="large" color="#FFFFFF" /></GradientTile>
                </View>
                <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("permIntroTitle")}</Text>
                <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("permIntroBody")}</Text>
                <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
                  {steps.map((p) => (
                    <View key={p} style={styles.listRow}>
                      <GradientTile kind="teal" size={36}><Icon name={META[p].icon} size="small" color="#FFFFFF" /></GradientTile>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: d.ink, textAlign: align }]}>{t(META[p].title)}</Text>
                        <Text style={[styles.rowBody, { color: d.text2, textAlign: align }]}>{t(META[p].why)}</Text>
                      </View>
                    </View>
                  ))}
                </ScrollView>
                <Button label={t("permAllowCta")} onPress={() => setPhase("step")} />
                <Pressable onPress={finish} style={styles.textBtn} hitSlop={8}>
                  <Text style={[styles.textBtnLabel, { color: d.text2 }]}>{t("permNotNow")}</Text>
                </Pressable>
              </>
            )}

            {phase === "step" && meta && (
              <>
                <View style={styles.progressRow}>
                  {steps.map((p, i) => (
                    <View
                      key={p}
                      style={[styles.seg, { backgroundColor: i <= idx ? d.teal : d.track }]}
                    />
                  ))}
                </View>
                <Text style={[styles.stepLabel, { color: d.muted, textAlign: align }]}>
                  {t("permStepOf").replace("{n}", String(idx + 1)).replace("{total}", String(steps.length))}
                </Text>

                <View style={styles.badge}>
                  <GradientTile kind="teal" size={56}><Icon name={meta.icon} size="large" color="#FFFFFF" /></GradientTile>
                </View>
                <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t(meta.title)}</Text>
                <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t(meta.why)}</Text>

                <View style={[styles.note, { backgroundColor: result ? d.warnBg : d.canvasAlt, borderColor: result ? d.warnBorder : d.borderSoft }]}>
                  <Text style={[styles.noteText, { color: result ? d.warnText : d.text2, textAlign: align }]}>
                    {result === "blocked"
                      ? t("permBlockedNote")
                      : result
                      ? t("permDeniedNote")
                      : `${t("permLimitedPrefix")} ${t(meta.limited)}`}
                  </Text>
                  {result ? (
                    <Text style={[styles.noteText, { color: d.warnText, textAlign: align, marginTop: 4 }]}>
                      {`${t("permLimitedPrefix")} ${t(meta.limited)}`}
                    </Text>
                  ) : null}
                </View>

                {showSettings ? (
                  <Button label={t("permOpenSettings")} onPress={openAppSettings} />
                ) : (
                  <Button
                    label={showRetry ? t("permTryAgain") : t("permAllow")}
                    onPress={onAllow}
                    loading={busy}
                  />
                )}
                <Pressable onPress={advance} style={styles.textBtn} hitSlop={8} disabled={busy}>
                  <Text style={[styles.textBtnLabel, { color: d.text2 }]}>{t("permSkip")}</Text>
                </Pressable>
              </>
            )}

            {phase === "done" && (
              <>
                <View style={[styles.badge, { backgroundColor: d.okBg }]}>
                  <Icon name="checkmark-circle-outline" size={30} color={d.okIcon} />
                </View>
                <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("permDoneTitle")}</Text>
                <Text style={[styles.body, { color: d.text2, textAlign: align }]}>
                  {allGranted ? t("permDoneBody") : t("permDoneSkippedBody")}
                </Text>
                {!allGranted && <Button label={t("permContinue")} onPress={finish} />}
              </>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 28,
    maxHeight: "92%",
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: { ...textStyle("h2") },
  body: { ...textStyle("bodyLarge", "regular"), marginTop: 8, marginBottom: 16 },
  list: { flexGrow: 0, marginBottom: 16 },
  listRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 8 },
  smallIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rowTitle: { ...textStyle("button") },
  rowBody: { ...textStyle("label", "regular"), marginTop: 2 },
  progressRow: { flexDirection: "row", gap: 6, marginBottom: 10 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  stepLabel: { ...textStyle("bodySmall", "medium", "mono"), marginBottom: 16 },
  note: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 16 },
  noteText: { ...textStyle("label", "regular") },
  textBtn: { alignItems: "center", paddingVertical: 14 },
  textBtnLabel: { ...textStyle("bodyLarge") },
});
