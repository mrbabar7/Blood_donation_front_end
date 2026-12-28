import React, { useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import QRCode from "react-native-qrcode-svg";
import ViewShot from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import AppText from "../src/components/AppText";
import { DetailHeader, LargeButton } from "../src/components/DesignKit";
import Icon from "../src/components/Icon";
import RequireAuth from "../src/components/RequireAuth";
import RequireMode from "../src/components/RequireMode";
import { SettingsCard, SettingsFailed, SettingsRow, settingsPage } from "../src/components/SettingsKit";
import { useAlert } from "../src/context/AlertContext";
import { useFeatureFlag } from "../src/context/FeatureFlagContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useToast } from "../src/context/ToastContext";
import { useRegions } from "../src/hooks/useRegions";
import DonorCardFace, { DonorCardSkeleton } from "../src/profile/DonorCardFace";
import { donorStanding, type MyDonor } from "../src/profile/donorDetails";
import { DonorInvitation } from "../src/profile/ProfileSections";
import { useMyDonor } from "../src/profile/useMyDonor";
import { openAppSettings } from "../src/services/permissionService";
import { useDesign } from "../src/theme/redesign";

function DonorCardScreen() {
  const d = useDesign();
  const { t } = useLanguage();
  const router = useRouter();
  const mine = useMyDonor();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/profile"));
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("digitalDonorCard")} onBack={goBack} />
      <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
        {mine.status === "registered" ? (
          <CardPage donor={mine.donor} />
        ) : mine.status === "loading" ? (
          <DonorCardSkeleton />
        ) : mine.status === "failed" ? (
          <SettingsCard>
            <SettingsFailed testID="donor-card-failed" title={t("dcLoadErrorTitle")} body={t("profLoadFailedBody")} onRetry={mine.reload} />
          </SettingsCard>
        ) : (
          <DonorInvitation onRegister={() => router.replace("/(tabs)/profile")} />
        )}
      </ScrollView>
    </View>
  );
}

function CardPage({ donor }: { donor: MyDonor }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const alert = useAlert();
  const toast = useToast();
  const { cityLabel } = useRegions();
  const narrow = useWindowDimensions().width < 360;
  const shareEnabled = useFeatureFlag("donor_card_share");
  const shot = useRef<ViewShot>(null);
  const [picture, setPicture] = useState(false);
  const [busy, setBusy] = useState<"share" | "save" | null>(null);
  const [bigQr, setBigQr] = useState(false);
  const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(language === "ur" ? "ur-PK" : "en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

  /** The card as a PNG file, without the words about tapping it. */
  const takePicture = async () => {
    setPicture(true);
    try {
      await new Promise<void>((drawn) => requestAnimationFrame(() => requestAnimationFrame(() => drawn())));
      const uri = await shot.current?.capture?.();
      if (!uri) throw new Error("no picture");
      return uri;
    } finally {
      setPicture(false);
    }
  };

  const share = async () => {
    setBusy("share");
    try {
      if (!(await Sharing.isAvailableAsync())) return alert(t("sharingUnavailableTitle"), t("sharingUnavailableBody"));
      await Sharing.shareAsync(await takePicture(), { mimeType: "image/png", dialogTitle: t("shareCard"), UTI: "public.png" });
    } catch {
      alert(t("couldntShareCard"), t("pleaseTryAgain"));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy("save");
    try {
      const allowed = await MediaLibrary.requestPermissionsAsync(true);
      if (!allowed.granted) {
        // The phone doesn't ask a second time: only its settings can change it
        const settings = allowed.canAskAgain ? [] : [{ text: t("cancel"), style: "cancel" as const }, { text: t("locOpenSettings"), onPress: openAppSettings }];
        return alert(t("dcPermissionTitle"), t("dcPermission"), settings);
      }
      await MediaLibrary.saveToLibraryAsync(await takePicture());
      toast(t("dcSaved"));
    } catch {
      alert(t("dcSaveFailedTitle"), t("pleaseTryAgain"));
    } finally {
      setBusy(null);
    }
  };

  const standing = donorStanding(donor);
  const resting = standing === "resting";
  const c = resting ? { bg: d.warnBg, line: d.warnBorder, icon: d.warnIcon, text: d.warnText } : { bg: d.okBg, line: d.okBorder, icon: d.okIcon, text: d.okText };
  const about = resting ? t("dcNextEligible").replace("{date}", date(donor.nextAvailableDate)) : t(standing === "off" ? "dcSwitchedOff" : "dcGiveNow");
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  // Side by side the Urdu labels don't fit a small phone
  const button = narrow ? null : { flex: 1 };
  return (
    <>
      <ViewShot ref={shot} options={{ format: "png", quality: 1 }}>
        <DonorCardFace donor={donor} city={cityLabel(donor.province ?? "", donor.district ?? "")} picture={picture} onQr={() => setBigQr(true)} />
      </ViewShot>

      <View testID={`donor-standing-${standing}`} style={[styles.standing, { flexDirection: row, backgroundColor: c.bg, borderColor: c.line }]}>
        <Icon symbol={resting ? "schedule" : "taskAlt"} size={20} color={c.icon} />
        <View style={{ flex: 1 }}>
          <AppText variant="body" weight="semibold" style={{ color: c.text, textAlign: align }}>{t(resting ? "notEligibleYet" : "eligibleToDonate")}</AppText>
          <AppText variant="label" weight="regular" style={{ color: c.text, textAlign: align }}>{about}</AppText>
        </View>
      </View>

      <View style={{ marginTop: 12 }}>
        <SettingsCard>
          <SettingsRow symbol="volunteerActivism" label={t("dcDonationsRecorded")} value={String(donor.livesSaved ?? 0)} />
          <SettingsRow icon="calendar-outline" label={t("dcCardIssued")} value={date(donor.cardIssuedAt ?? donor.createdAt)} last />
        </SettingsCard>
      </View>

      <View style={{ flexDirection: narrow ? "column" : row, gap: 10, marginTop: 18 }}>
        {shareEnabled ? <LargeButton label={t("heroShare")} loading={busy === "share"} disabled={busy === "save"} onPress={share} icon={<Icon name="share-social-outline" size={20} color="#FFFFFF" />} style={button} /> : null}
        <LargeButton label={t("save")} variant="outline" loading={busy === "save"} disabled={busy === "share"} onPress={save} icon={<Icon name="download-outline" size={20} color={d.ink} />} style={button} />
      </View>
      <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: "center", marginTop: 14 }}>{t("dcShowStaff")}</AppText>

      <LargeQr donor={donor} visible={bigQr} onClose={() => setBigQr(false)} />
    </>
  );
}

function LargeQr({ donor, visible, onClose }: { donor: MyDonor; visible: boolean; onClose: () => void }) {
  const d = useDesign();
  const { t } = useLanguage();
  const { width, height } = useWindowDimensions();
  const size = Math.min(280, width - 96, height - 220);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable testID="qr-scrim" onPress={onClose} accessible={false} style={[styles.overlay, { backgroundColor: d.scrim }]}>
        {/* White in dark mode too: a scanner needs the light border */}
        <View testID="qr-large" accessibilityViewIsModal style={styles.big}>
          <QRCode value={donor._id} size={size} backgroundColor="#FFFFFF" color="#000000" />
          {donor.donorCode ? <AppText variant="h4" style={{ color: "#122C28", marginTop: 14 }}>{`\u200E${donor.donorCode}\u200E`}</AppText> : null}
          <LargeButton label={t("closeLabel")} onPress={onClose} style={{ alignSelf: "stretch", marginTop: 16 }} />
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  standing: { gap: 10, borderWidth: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, marginTop: 14 },
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  big: { backgroundColor: "#FFFFFF", borderRadius: 24, padding: 24, alignItems: "center" },
});

// Donor-only screen: reached by a deep link, a notification or router.push while another mode
// is active, it offers to switch the mode instead (see components/RequireMode.tsx).
export default function DonorCard() {
  return (
    <RequireAuth>
      <RequireMode mode="donor">
        <DonorCardScreen />
      </RequireMode>
    </RequireAuth>
  );
}
