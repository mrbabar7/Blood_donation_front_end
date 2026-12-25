// Needs Attention statement entry (board 27, UI/UX G.7) and the Admin outcome and
// appeal (board 28, G.8) of the new Request Lifecycle. Renders the server's card
// view only; the server decides what can be sent and refuses anything else.
import React, { useState } from "react";
import { Image, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import AppText from "./AppText";
import { chooseDocument } from "../organizations/pickFile";
import AppButton from "./AppButton";
import Icon from "./Icon";
import LifecycleButton from "./LifecycleButton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { lang, pktDateTime } from "../utils/lifecycleTime";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { finalNameKey, stageNameKey } from "../utils/lifecyclePresentation";
import { appealDaysLeft, methodTag, outcomeMeaningKey, statementLabelKey, type LcCardView } from "../utils/lifecycleCardModel";

export type PickedFile = { uri: string; name: string; type: string };

/** Lets the user pick one photo for evidence. Null when cancelled or not allowed. */
async function pickEvidencePhoto(): Promise<PickedFile | null> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== "granted") return null;
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 });
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  const type = a.mimeType || "image/jpeg";
  return { uri: a.uri, name: a.fileName || `evidence.${type.split("/")[1] || "jpg"}`, type };
}

function Sheet({ visible, onClose, children, testID }: { visible: boolean; onClose: () => void; children: React.ReactNode; testID?: string }) {
  const d = useDesign();
  const still = useReduceMotion();
  return (
    <Modal visible={visible} transparent animationType={still ? "none" : "slide"} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={onClose} />
      <View testID={testID} style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "88%" }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </Modal>
  );
}

/** One photo, or one document (PDF) such as a hospital or blood bank record. */
function EvidencePicker({ file, onChange }: { file: PickedFile | null; onChange: (f: PickedFile | null) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const [problem, setProblem] = useState<string | null>(null);
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const photo = async () => {
    setProblem(null);
    const f = await pickEvidencePhoto();
    if (f) onChange(f);
  };
  const document = async () => {
    setProblem(null);
    const r = await chooseDocument("evidence");
    if (!r) return;
    if ("problem" in r) setProblem(t(r.problem === "orgFileTooLarge" ? "lc2EvidenceTooLarge" : "lc2EvidenceWrongType"));
    else onChange({ uri: r.file.uri, name: r.file.name, type: r.file.mimeType });
  };
  return (
    <View style={{ gap: 8, borderWidth: 1, borderStyle: "dashed", borderColor: d.border, borderRadius: 12, padding: 12 }}>
      {file ? (
        <View testID="lc-evidence-file" style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
          {file.type.startsWith("image/") ? <Image source={{ uri: file.uri }} style={{ width: 40, height: 40, borderRadius: 6 }} /> : <Icon name="document-text-outline" size={24} tone="secondary" />}
          <View style={{ flex: 1 }}>
            <AppText variant="bodySmall" weight="semibold" style={{ color: d.ink, textAlign: align }}>{t("lc2StmtEvidenceChosen")}</AppText>
            <AppText variant="caption" numberOfLines={1} style={{ color: d.muted, textAlign: align }}>{file.name}</AppText>
          </View>
          <Pressable testID="lc-evidence-remove" onPress={() => onChange(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("lc2RemoveDonor")}>
            <Icon name="close" size={18} tone="secondary" />
          </Pressable>
        </View>
      ) : (
        <>
          <AppText variant="bodySmall" weight="semibold" style={{ color: d.ink, textAlign: align }}>{t("lc2StmtEvidence")}</AppText>
          <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2StmtEvidenceHint")}</AppText>
          <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            <LifecycleButton testID="lc-evidence-photo" label={t("lc2EvidencePhoto")} onPress={photo} style={{ flexGrow: 1 }} />
            <LifecycleButton testID="lc-evidence-document" label={t("lc2EvidenceDocument")} onPress={document} style={{ flexGrow: 1 }} />
          </View>
        </>
      )}
      {problem ? <AppText variant="caption" accessibilityRole="alert" style={{ color: d.red, textAlign: align }}>{problem}</AppText> : null}
    </View>
  );
}

/** Board 27: one statement per party, optional details and one file, can't be edited. */
export function StatementSheet({
  card, action, visible, busy, onClose, onSend,
}: {
  card: LcCardView; action: string | null; visible: boolean; busy: boolean;
  onClose: () => void; onSend: (action: string, details: string, file: PickedFile | null) => void;
}) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const tr = (k: string) => t(k as TranslationKey);
  const [details, setDetails] = useState("");
  const [file, setFile] = useState<PickedFile | null>(null);
  const choices = card.allowedActions.filter((a) => a.enabled).map((a) => a.action);
  const [choice, setChoice] = useState<string | null>(action);
  React.useEffect(() => { if (visible) setChoice(action); }, [visible, action]);
  return (
    <Sheet visible={visible} onClose={onClose} testID="lc-statement-sheet">
      <View style={{ alignSelf: isRTL ? "flex-end" : "flex-start", backgroundColor: d.amberTint, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
        <AppText variant="caption" style={{ color: d.amber, textAlign: align }}>{[t("lc2StageNeedsAttention"), methodTag(card, tr, lang(language)), t("lc2StageOf").replace("{n}", "5").replace("{stage}", tr(stageNameKey("donation_started")))].join(" · ")}</AppText>
      </View>
      {card.needsAttentionAt ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2StmtSince").replace("{time}", pktDateTime(card.needsAttentionAt, lang(language)))}</AppText> : null}
      <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }}>{t("lc2StmtTitle")}</AppText>
      <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("lc2StmtContext")}</AppText>
      <View style={{ gap: 8 }}>
        {choices.map((a) => (
          <Pressable
            key={a}
            testID={`lc-stmt-${a}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: choice === a }}
            onPress={() => setChoice(a)}
            style={{ flexDirection: row, alignItems: "center", gap: 10, borderWidth: 1.5, borderColor: choice === a ? d.teal : d.border, borderRadius: 12, padding: 12 }}
          >
            <Icon name={choice === a ? "radio-button-on" : "radio-button-off"} size={18} tone={choice === a ? "active" : "secondary"} />
            <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{tr(statementLabelKey(a))}</AppText>
          </Pressable>
        ))}
      </View>
      <AppText variant="label" style={{ color: d.text2, textAlign: align }}>{t("lc2StmtDetails")}</AppText>
      <TextInput
        testID="lc-stmt-details"
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={2000}
        placeholder={t("lc2StmtDetailsPlaceholder")}
        placeholderTextColor={d.muted}
        style={{ minHeight: 90, borderWidth: 1, borderColor: d.border, borderRadius: 12, padding: 12, color: d.ink, textAlign: align, textAlignVertical: "top" }}
      />
      <EvidencePicker file={file} onChange={setFile} />
      <View style={{ flexDirection: row, gap: 8 }}>
        <Icon name="lock-closed-outline" size={14} tone="secondary" />
        <AppText variant="caption" style={{ color: d.muted, flex: 1, textAlign: align }}>{t("lc2StmtPrivacy")}</AppText>
      </View>
      <AppText variant="caption" weight="semibold" style={{ color: d.red, textAlign: align }}>{t("lc2StmtWarning")}</AppText>
      <AppButton testID="lc-stmt-send" label={t("lc2StmtSend")} isLoading={busy} disabled={!choice} onPress={() => { if (choice) onSend(choice, details.trim(), file); }} />
    </Sheet>
  );
}

/** Can't Help Now: an optional reason (D-21 (4)). It is kept with the request and changes nothing else. */
export function DeclineSheet({ name, blocks, busy, onClose, onSend }: { name: string; blocks: boolean; busy: boolean; onClose: () => void; onSend: (reason: string) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const [reason, setReason] = useState("");
  return (
    <Sheet visible onClose={onClose} testID="lc-decline-sheet">
      <AppText variant="h3" weight="semibold" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{t("lc2ActCantHelpNow")}</AppText>
      <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t(blocks ? "lc2DeclineBody" : "lc2DeclineBodyAccepted").replace("{name}", name)}</AppText>
      <AppText variant="label" style={{ color: d.text2, textAlign: align }}>{t("lc2DeclineReason")}</AppText>
      <TextInput
        testID="lc-decline-reason-input"
        value={reason}
        onChangeText={setReason}
        maxLength={200}
        accessibilityLabel={t("lc2DeclineReason")}
        placeholder={t("lc2DeclinePlaceholder")}
        placeholderTextColor={d.muted}
        style={{ minHeight: 48, borderWidth: 1, borderColor: d.border, borderRadius: 12, padding: 12, color: d.ink, textAlign: align }}
      />
      <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2DeclineSeen").replace("{name}", name)}</AppText>
      <LifecycleButton testID="lc-decline-send" kind="ending" label={t("lc2ActCantHelpNow")} busy={busy} onPress={() => onSend(reason.trim())} />
      <LifecycleButton label={t("cancel")} onPress={onClose} />
    </Sheet>
  );
}

/** Board 28: the appeal form. One appeal per party per case, decided by a different Admin. */
export function AppealSheet({
  visible, busy, title, onClose, onSend, withFile = true,
}: {
  visible: boolean; busy: boolean; title: string; onClose: () => void; onSend: (reason: string, file: PickedFile | null) => void; withFile?: boolean;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<PickedFile | null>(null);
  return (
    <Sheet visible={visible} onClose={onClose} testID="lc-appeal-sheet">
      <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }}>{title}</AppText>
      <AppText variant="label" style={{ color: d.text2, textAlign: align }}>{t("lc2AppealReason")}</AppText>
      <TextInput
        testID="lc-appeal-reason"
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={2000}
        placeholderTextColor={d.muted}
        style={{ minHeight: 110, borderWidth: 1, borderColor: d.border, borderRadius: 12, padding: 12, color: d.ink, textAlign: align, textAlignVertical: "top" }}
      />
      {withFile ? <EvidencePicker file={file} onChange={setFile} /> : null}
      {withFile ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2EvidencePrivacyShort")}</AppText> : null}
      <AppText variant="caption" weight="semibold" style={{ color: d.red, textAlign: align }}>{t("lc2AppealWarning")}</AppText>
      <AppButton testID="lc-appeal-send" label={t("lc2AppealSend")} isLoading={busy} disabled={!reason.trim()} onPress={() => onSend(reason.trim(), file)} />
    </Sheet>
  );
}

/** Under the card: the sent statement, the Admin outcome with "Appeal · n days left", and a restriction. */
export function CasePanel({ card, nowMs, onAppeal, onAppealRestriction }: { card: LcCardView; nowMs: number; onAppeal: () => void; onAppealRestriction: () => void }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const tr = (k: string) => t(k as TranslationKey);
  const c = card.case;
  if (!c) return null;
  const days = appealDaysLeft(card, nowMs);
  const meaning = outcomeMeaningKey(card);
  const box = { backgroundColor: d.surface, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: d.border } as const;
  const mine = c.appeal.mine;
  return (
    <View style={{ gap: 12, marginTop: 12 }}>
      {c.myStatement ? (
        <View style={box} testID="lc-my-statement">
          <AppText variant="label" weight="semibold" style={{ color: d.ink, textAlign: align }}>{t("lc2StmtYours")}</AppText>
          <AppText variant="body" style={{ color: d.ink, textAlign: align }}>{tr(statementLabelKey(c.myStatement.via))}</AppText>
          {c.myStatement.details ? <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{c.myStatement.details}</AppText> : null}
          <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2StmtSent")} · {pktDateTime(c.myStatement.at, lang(language))}</AppText>
          {c.otherStatementGiven ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2StmtOtherGiven")}</AppText> : null}
        </View>
      ) : null}

      {c.outcome ? (
        <View style={box} testID="lc-outcome">
          <AppText variant="label" style={{ color: d.muted, textAlign: align }}>{t("lc2OutcomeTitle")}</AppText>
          <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }}>{tr(finalNameKey(c.outcome.status))}</AppText>
          <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>
            {t("lc2OutcomeDecided").replace("{time}", pktDateTime(c.outcome.at, lang(language)))}{c.outcome.appealedFrom ? ` · ${t("lc2OutcomeChanged")}` : ""}
          </AppText>
          {meaning ? (
            <>
              <AppText variant="label" weight="semibold" style={{ color: d.ink, marginTop: 4, textAlign: align }}>{t("lc2OutcomeMeaning")}</AppText>
              <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{tr(meaning)}</AppText>
            </>
          ) : null}
          {days != null ? (
            <View style={{ gap: 6, marginTop: 4 }}>
              <AppText variant="label" weight="semibold" style={{ color: d.ink, textAlign: align }}>
                {days === 1 ? t("lc2AppealDayLeft") : t("lc2AppealDaysLeft").replace("{n}", String(days))}
              </AppText>
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2AppealUntil").replace("{time}", pktDateTime(c.appeal.deadline, lang(language)))}</AppText>
              <AppButton testID="lc-appeal" label={t("lc2AppealOpen")} variant="outline" height={44} onPress={onAppeal} />
            </View>
          ) : null}
          {mine ? (
            <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }} testID="lc-appeal-status">
              {mine.status === "pending" ? t("lc2AppealPending") : mine.status === "changed" ? t("lc2AppealChanged") : t("lc2AppealUpheld")}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {c.restriction && c.restriction.active ? (
        <View style={[box, { borderColor: d.red }]} testID="lc-restriction">
          <AppText variant="label" weight="semibold" style={{ color: d.red, textAlign: align }}>{t("lc2RestrictionTitle")}</AppText>
          <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>
            {(card.role === "seeker" ? t("lc2RestrictionSeeker") : t("lc2RestrictionDonor")).replace("{time}", pktDateTime(c.restriction.until, lang(language)))}
          </AppText>
          {c.restriction.appeal ? (
            <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2RestrictionAppealPending")}</AppText>
          ) : (
            <AppButton testID="lc-restriction-appeal" label={t("lc2RestrictionAppeal")} variant="outline" height={44} onPress={onAppealRestriction} />
          )}
        </View>
      ) : null}
    </View>
  );
}
