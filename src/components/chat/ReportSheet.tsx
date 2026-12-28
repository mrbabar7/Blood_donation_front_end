import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import AppButton from "../AppButton";
import AppText from "../AppText";
import BottomSheet, { SheetTitle } from "../BottomSheet";
import StickyFooter from "../StickyFooter";
import TextBox from "../TextBox";
import { useDesign } from "../../theme/redesign";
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
    <BottomSheet visible={visible} onClose={onClose} busy={busy} error={error} testID="chat-report">
      <SheetTitle>{title}</SheetTitle>
      <AppText variant="body" weight="medium" style={{ color: d.text2, textAlign: isRTL ? "right" : "left" }}>{t("convReportBody")}</AppText>
      <View accessibilityRole="radiogroup" style={[styles.chips, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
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
              style={[styles.chip, { backgroundColor: on ? d.btn : d.surface, borderColor: on ? d.btn : d.field }]}
            >
              <AppText variant="body" weight="semibold" style={{ color: on ? d.btnInk : d.ink }}>{t(reportReasonKey(r))}</AppText>
            </Pressable>
          );
        })}
      </View>
      <TextBox label={t("convReportNote")} value={note} onChangeText={setNote} max={300} />
      <StickyFooter>
        <AppButton label={t("convReportSend")} variant="red" isLoading={busy} onPress={submit} />
      </StickyFooter>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 8 },
});
