// Where a blood bank's registration stands: what to fix, the steps of the review, the video
// call, or the decision, with the answers that were sent.
import React from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ServicesPageBar } from "../components/ServicesTabBar";
import { useAlert } from "../context/AlertContext";
import { useOrgText, type OrgTextKey } from "../i18n/organizationTranslations";
import type { OrganizationApplication } from "../api/organizations";
import { BankButton, BankCard, BankHeader, BankText, LineIcon, useBankLook, PAGE_END } from "./BankKit";
import { BankNote, TrackSteps, useMoment } from "./BankParts";
import { useFullDay } from "./BankFormParts";
import { reviewSteps } from "./registration";
import { correctionLabelKey, stepForItem } from "./wizard";

type Tone = "amber" | "info" | "good" | "maroon" | "plain";

export default function BankApplicationStatus({ app, onBack, onWithdraw, withdrawing }: { app: OrganizationApplication; onBack: () => void; onWithdraw: () => void; withdrawing: boolean }) {
  const { c, row } = useBankLook();
  const { t } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const moment = useMoment();
  const fullDay = useFullDay();
  const review = app.review;
  const video = review?.video ?? null;
  const fixes = app.status === "changes_requested" ? review?.corrections ?? [] : [];
  const waiting = app.status === "submitted" || app.status === "in_review" || app.status === "changes_requested";
  const name = app.organization.tradingName || app.organization.legalName || t("untitledBloodBank");
  const day = (iso?: string | null) => fullDay(iso).replace(/ \d{4}$/, "");

  const open = (step?: string) => router.push({ pathname: "/organization/apply/[id]", params: { id: app.id, type: app.type, ...(step ? { step } : {}) } });

  // What the coloured card at the top says: [colour, small line, heading, text].
  const hero = (): [Tone, string, string, string] => {
    switch (app.status) {
      case "changes_requested":
        return ["amber", t("bsNeedInfo"), fixes.length === 1 ? t("bsFixOne") : t("bsFixMany", { n: fixes.length }), t("bsFixBody")];
      case "approved":
        if (review?.standing === "licence_expired") return ["amber", t("orgStatusLicenceExpired"), t("licenceExpiredTitle"), t("standingLicenceExpired")];
        if (review?.organizationStatus === "suspended") return ["maroon", t("orgStatusSuspended"), t("suspendedTitle"), review.suspension?.reason || t("suspendedBody")];
        if (review?.standing === "paused") return ["amber", t("orgStatusPaused"), t("pausedTitle"), t("standingPaused")];
        return ["good", t("orgStatusApproved"), t("bsApproved"), t("approvedBodyBlood")];
      case "rejected":
        return ["maroon", t("orgStatusRejected"), t("rejectedTitle"), t("rejectedApplyAgain")];
      case "withdrawn":
        return ["plain", t("orgStatusWithdrawn"), t("bsWithdrawn"), t("withdrawnNote")];
      default:
        if (video?.status === "scheduled") return ["info", t("bsWithUs"), t("bsCallBooked"), moment(video.scheduledAt)];
        if (video?.status === "no_show") return ["amber", t("bsWithUs"), t("bsCallMissed"), t("videoNoShow")];
        return ["info", t("bsWithUs"), t("bsChecking"), app.resubmittedAt ? t("resubmittedNote") : t("bsCheckingBody")];
    }
  };
  const [tone, small, heading, body] = hero();
  const [bg, ink] = { amber: [c.amberTint, c.amberInk], info: [c.infoTint, c.infoInk], good: [c.goodTint, c.openInk], maroon: [c.maroonTint, c.maroonInk], plain: [c.plainTint, c.text] }[tone];

  const joinCall = async (link: string) => {
    try {
      await Linking.openURL(link);
    } catch {
      alert(t("videoCallTitle"), link);
    }
  };
  const bullet = (text: string) => (
    <View key={text} style={{ flexDirection: row, gap: 8 }}>
      <LineIcon name="check" size={18} color={c.greenInk} />
      <BankText style={{ flex: 1 }}>{text}</BankText>
    </View>
  );
  const said = (text: string) => (
    <View style={{ gap: 2 }}>
      <BankText size="small" color={c.muted}>{t("videoFromTeam")}</BankText>
      <BankText color={c.ink}>{text}</BankText>
    </View>
  );

  const sent = app.submittedAt ? t("bsSent", { day: day(app.submittedAt) }) : undefined;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={name} subtitle={sent} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: bg }]}>
          <BankText size="link" color={ink}>{small}</BankText>
          <BankText size="page" style={{ fontSize: 21, lineHeight: 28 }}>{heading}</BankText>
          <BankText style={{ fontSize: 15, lineHeight: 21 }}>{body}</BankText>
          {review?.decidedAt && (app.status === "approved" || app.status === "rejected") ? <BankText size="small">{t("bsDecided", { day: fullDay(review.decidedAt) })}</BankText> : null}
        </View>

        {fixes.length > 0 && !!review?.correctionMessage && <BankCard>{said(review.correctionMessage)}</BankCard>}
        {fixes.map((item, i) => {
          const key = correctionLabelKey(item);
          const what = key ? t(key as OrgTextKey) : item.field;
          const doc = item.section === "documents";
          return (
            <BankCard key={`${item.section}.${item.field}.${i}`}>
              <View style={{ flexDirection: row, gap: 12 }}>
                <LineIcon name="form" color={c.maroonInk} />
                <View style={{ flex: 1, gap: 2 }}>
                  <BankText size="strong">{what}</BankText>
                  <BankText>{t("bsReviewerNote", { note: item.reason })}</BankText>
                </View>
              </View>
              <BankButton kind="primary" icon={doc ? "form" : undefined} label={t(doc ? "bsReplace" : "bsChange")} accessibilityLabel={`${t(doc ? "bsReplace" : "bsChange")}, ${what}`} onPress={() => open(stepForItem(item, app.form))} />
            </BankCard>
          );
        })}

        {app.status === "rejected" && !!review?.rejection && (
          <BankCard>
            <BankText size="strong">{t("rejectedWhy")}</BankText>
            {review.rejection.reasons.map((r) => <BankText key={r} color={c.ink}>{r}</BankText>)}
            {review.rejection.note ? said(review.rejection.note) : null}
          </BankCard>
        )}

        {video?.status === "scheduled" && waiting && (
          <BankCard>
            <BankText size="strong">{t("videoCallTitle")}</BankText>
            <BankText color={c.ink}>{moment(video.scheduledAt)}, {video.methodLabel}</BankText>
            {video.link ? <BankButton kind="primary" label={t("joinCall")} onPress={() => joinCall(video.link)} /> : video.method === "whatsapp_video" ? <BankText>{t("videoWhatsappNote")}</BankText> : null}
            {video.instructions ? said(video.instructions) : null}
            <BankText size="link">{t("videoReadyTitle")}</BankText>
            {[t("videoReadyCnic"), t("videoReadyLicence"), t("videoReadyBranch")].map(bullet)}
          </BankCard>
        )}

        {waiting && (
          <>
            <BankText size="section">{t("bsProgress")}</BankText>
            <BankCard><TrackSteps steps={reviewSteps(app)} /></BankCard>
            <BankNote icon="shield" text={t("bsHidden")} />
          </>
        )}

        {app.status === "approved" && <BankButton kind="primary" label={t("bsOpenWorkplace")} onPress={() => router.push("/organization/workplaces")} />}
        {(app.status === "rejected" || app.status === "withdrawn") && <BankButton kind="primary" label={t("registerAgain")} onPress={() => router.push("/organization/register")} />}
        <View style={{ flexDirection: row, gap: 12 }}>
          <BankButton kind="plain" label={t("bsAnswers")} onPress={() => router.push({ pathname: "/organization/answers/[id]", params: { id: app.id } })} style={{ flex: 1 }} />
          {app.canWithdraw && <BankButton kind="plain" label={t("bsWithdraw")} onPress={onWithdraw} loading={withdrawing} style={{ flex: 1 }} />}
        </View>
      </ScrollView>
      <ServicesPageBar from="services" />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
  hero: { gap: 5, borderRadius: 18, padding: 18 },
});
