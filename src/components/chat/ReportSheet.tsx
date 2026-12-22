import React, { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { FormField, LargeButton } from "../DesignKit";
import { useDesign } from "../../theme/redesign";
import { textStyle } from "../../theme/typography";
import { useOrgText, OrgTextKey } from "../../i18n/organizationTranslations";
import { REPORT_REASONS, reportReasonKey } from "../../chat/conversationModel";
import type { ReportReason } from "../../api/conversations";

// Report a message or a conversation to the platform team. Used by service chats and by
// donor and seeker chats. "Other" needs a short note.
export default function ReportSheet({
  visible,
  title,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onSubmit: (reason: ReportReason, note: string) => Promise<void>;
}) {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string) => tk(k as OrgTextKey);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) {
      setReason(null);
      setNote("");
      setError("");
    }
  }, [visible]);
  const align = isRTL ? "right" : "left";

  const submit = async () => {
    if (!reason) return setError(t("convReportChoose"));
    if (reason === "other" && note.trim().length < 5) return setError(t("convReportSayWhat"));
    setBusy(true);
    try {
      await onSubmit(reason, note.trim());
    } catch (e: any) {
      setError(e?.message || t("tryAgain"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t("cancel")} />
        <View style={[styles.sheet, { backgroundColor: d.surface }]}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{title}</Text>
            <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("convReportBody")}</Text>
            <View style={[styles.chips, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
              {REPORT_REASONS.map((r) => {
                const on = reason === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => {
                      setReason(r);
                      setError("");
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.chip, { backgroundColor: on ? d.ink : d.surface, borderColor: on ? d.ink : d.border }]}
                  >
                    <Text style={[styles.chipText, { color: on ? d.surface : d.ink }]}>{t(reportReasonKey(r))}</Text>
                  </Pressable>
                );
              })}
            </View>
            <FormField label={t("convReportNote")} value={note} onChangeText={setNote} maxLength={300} multiline />
            {!!error && <Text style={[styles.body, { color: d.red, textAlign: align }]}>{error}</Text>}
            <LargeButton label={t("convReportSend")} variant="red" loading={busy} onPress={submit} style={{ marginTop: 12 }} />
            <LargeButton label={t("cancel")} variant="outline" onPress={onClose} style={{ marginTop: 8 }} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: "80%" },
  title: { ...textStyle("h4"), marginBottom: 6 },
  body: { ...textStyle("bodySmall"), marginBottom: 12 },
  chips: { flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { ...textStyle("bodySmall") },
});
