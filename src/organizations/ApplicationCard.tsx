// One registration application in a list: whose it is, where it stands and what to do next.
import React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useAlert } from "../context/AlertContext";
import { useOrgText } from "../i18n/organizationTranslations";
import { organizationsApi, type OrganizationApplication } from "../api/organizations";
import { BLOOD_FORM, errorMessage, formatDay, formatWhen, statusMeta } from "./wizard";
import { BankButton, BankCard, BankPill, BankText, useBankLook, type BankTone } from "./BankKit";

const TONES: Record<string, BankTone> = { ok: "green", warn: "amber", neutral: "plain" };

export default function ApplicationCard({ app, onChanged }: { app: OrganizationApplication; onChanged: () => void }) {
  const { row } = useBankLook();
  const { t, tt } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const standing = app.type === "bloodbank" ? app.review?.standing : null;
  const meta = statusMeta(app.status, app.review?.organizationStatus, standing);
  const name = app.organization.tradingName || app.organization.legalName || tt("untitledBloodBank", app.type);

  const summary = () => {
    const video = app.review?.video;
    const waiting = app.status === "submitted" || app.status === "in_review";
    if (waiting && video?.status === "scheduled" && video.scheduledAt) return t("videoOnTemplate", { date: formatWhen(video.scheduledAt) });
    if (app.status === "submitted") return t("submittedOnTemplate", { date: formatDay(app.resubmittedAt || app.submittedAt) });
    if (app.status === "in_review") return t("inReviewSinceTemplate", { date: formatDay(app.resubmittedAt || app.submittedAt) });
    if (app.status === "changes_requested") return t("changesRequestedSummary");
    if (app.status === "approved") {
      if (standing === "licence_expired") return t("licenceExpiredSummary");
      if (standing === "paused") return t("pausedSummary");
      if (app.review?.organizationStatus === "suspended") return t("suspendedSummary");
      return app.form === BLOOD_FORM ? t("approvedSummaryBlood") : tt("approvedSummary", app.type);
    }
    if (app.status === "rejected") return t("rejectedSummary");
    if (app.status === "withdrawn") return t("withdrawnOnTemplate", { date: formatDay(app.withdrawnAt) });
    const n = app.missing.length;
    return n === 0 ? t("readyToSubmit") : n === 1 ? t("oneItemLeft") : t("itemsLeftTemplate", { n });
  };

  const draft = app.status === "draft";
  const open = () => router.push({ pathname: draft ? "/organization/apply/[id]" : "/organization/application/[id]", params: { id: app.id, type: app.type, called: name } });
  const discard = () =>
    alert(t("discardTitle"), t("discardBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("discardDraft"),
        style: "destructive",
        onPress: async () => {
          try {
            await organizationsApi.discard(app.id);
            onChanged();
          } catch (err) {
            alert(t("couldntDiscard"), errorMessage(err, t("tryAgain")));
          }
        },
      },
    ]);

  const next = draft ? t("continueLabel") : app.status === "changes_requested" ? t("makeChanges") : t("viewLabel");
  return (
    <BankCard>
      <View style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <BankText size="strong">{name}</BankText>
          <BankText size="small">{tt("orgTypeBloodBank", app.type)}</BankText>
        </View>
        <BankPill label={t(meta.labelKey)} tone={TONES[meta.kind]} />
      </View>
      <BankText>{summary()}</BankText>
      <View style={{ flexDirection: row, gap: 10 }}>
        {draft && <BankButton label={t("discardDraft")} onPress={discard} style={{ flex: 1 }} />}
        <BankButton label={next} accessibilityLabel={`${next}, ${name}`} kind={draft || app.status === "changes_requested" ? "primary" : "outline"} onPress={open} style={{ flex: 1 }} />
      </View>
    </BankCard>
  );
}
