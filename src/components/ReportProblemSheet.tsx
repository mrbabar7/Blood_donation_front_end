// Report a Problem (RL-95): a message to Support about this card. Once it is sent, the same
// sheet says so.
import React from "react";
import AppButton from "./AppButton";
import AppText from "./AppText";
import BottomSheet, { SheetDone, SheetTitle } from "./BottomSheet";
import StickyFooter from "./StickyFooter";
import TextBox from "./TextBox";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";

export default function ReportProblemSheet({ text, onText, busy, sent, error, onSend, onClose }: {
  text: string;
  onText: (text: string) => void;
  busy: boolean;
  sent: boolean;
  error: string | null;
  onSend: () => Promise<void>;
  onClose: () => void;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  return (
    <BottomSheet visible onClose={onClose} busy={busy} error={error} testID="lc-report-sheet">
      <SheetTitle>{t("lc2ReportProblem")}</SheetTitle>
      {sent ? (
        <SheetDone title={t("lc2ReportSentTitle")} body={t("lc2ReportSentBody")} onDone={onClose} />
      ) : (
        <>
          <AppText variant="body" weight="medium" style={{ color: d.text2, textAlign: isRTL ? "right" : "left" }}>{t("lc2ReportHint")}</AppText>
          <TextBox testID="lc-report-text" label={t("lc2ReportPlaceholder")} value={text} onChangeText={onText} max={2000} disabled={busy} />
          <StickyFooter>
            <AppButton testID="lc-report-send" label={t("lc2ReportSend")} isLoading={busy} disabled={!text.trim()} onPress={onSend} />
          </StickyFooter>
        </>
      )}
    </BottomSheet>
  );
}
