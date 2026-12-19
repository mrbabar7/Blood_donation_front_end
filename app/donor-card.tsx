import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Modal,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import ViewShot from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import { useRouter } from "expo-router";
import { donorApi } from "../src/api/donor";
import { useAuth } from "../src/context/AuthContext";
import { APP_NAME } from "../src/constants/brand";
import { useFeatureFlag } from "../src/context/FeatureFlagContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { DetailHeader, Card, LargeButton } from "../src/components/DesignKit";
import Skeleton from "../src/components/Skeleton";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";
import RequireAuth from "../src/components/RequireAuth";
import RequireMode from "../src/components/RequireMode";

type Donor = {
  _id: string;
  fullName: string;
  bloodType: string;
  province?: string;
  district: string;
  livesSaved: number;
  isAvailable?: boolean;
  nextAvailableDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
  // Issued by the server (models/formModel.js): the donor ID printed on the
  // card, when the card was issued, and when a partner last scanned it.
  donorCode?: string;
  cardIssuedAt?: string | null;
  cardVerifiedAt?: string | null;
};

const donorCode = (d: Donor) => d.donorCode ?? "";

function DonorCardScreen() {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { user } = useAuth();
  const [donor, setDonor] = useState<Donor | null>(null);
  // "loading" until the status request settles. Registration is only offered
  // once the server has actually said "not a donor" (never while unresolved).
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bigQr, setBigQr] = useState(false);
  const shareEnabled = useFeatureFlag("donor_card_share");
  const shotRef = useRef<ViewShot>(null);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const fmt = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString(
          language === "ur" ? "ur-PK" : "en-GB",
          { day: "numeric", month: "short", year: "numeric" },
        )
      : "";

  const loadDonor = useCallback(() => {
    let active = true;
    setLoadState("loading");
    donorApi
      .checkStatus()
      .then((res) => {
        if (!active) return;
        setDonor(res.data.registered ? res.data.donor : null);
        setLoadState("ready");
      })
      .catch(() => {
        if (active) setLoadState("error");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => loadDonor(), [loadDonor]);

  // Captures the rendered card (colors, QR and all) as a PNG and shares that
  // file, so it shows up as a real image on WhatsApp instead of a link preview.
  const share = async () => {
    if (!donor || !shotRef.current?.capture) return;
    setSharing(true);
    try {
      const uri = await shotRef.current.capture();
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(uri, {
          mimeType: "image/png",
          dialogTitle: t("shareCard"),
          UTI: "public.png",
        });
      } else {
        alert(t("sharingUnavailableTitle"), t("sharingUnavailableBody"));
      }
    } catch {
      alert(t("couldntShareCard"), t("pleaseTryAgain"));
    } finally {
      setSharing(false);
    }
  };

  // Saves the same PNG straight into the phone's photo library.
  const saveToPhone = async () => {
    if (!donor || !shotRef.current?.capture) return;
    setSaving(true);
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        alert(t("dcSaveFailed"), t("dcPermission"));
        return;
      }
      const uri = await shotRef.current.capture();
      await MediaLibrary.saveToLibraryAsync(uri);
      alert(t("dcTitle"), t("dcSaved"));
    } catch {
      alert(t("dcSaveFailed"), t("pleaseTryAgain"));
    } finally {
      setSaving(false);
    }
  };

  // 1) Unresolved: centered full-screen skeleton shaped like the card.
  if (loadState === "loading") {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("dcTitle")} onBack={() => router.back()} />
        <View style={{ flex: 1, justifyContent: "center", padding: 16 }}>
          <View style={[styles.card, { borderColor: d.border, backgroundColor: d.surface }]}>
            <View style={[styles.cardTop, { backgroundColor: d.surface, flexDirection: rowDir }]}>
              <Skeleton width={44} height={44} radius={12} />
              <View style={[{ flex: 1 }, isRTL ? { marginRight: 14 } : { marginLeft: 14 }]}>
                <Skeleton width="45%" height={16} style={{ marginBottom: 8 }} />
                <Skeleton width="60%" height={11} />
              </View>
            </View>
            <View style={[styles.cardBody, { flexDirection: rowDir }]}>
              <View style={{ flex: 1 }}>
                <Skeleton width="30%" height={11} style={{ marginBottom: 10 }} />
                <Skeleton width="70%" height={20} style={{ marginBottom: 12 }} />
                <Skeleton width="35%" height={28} style={{ marginBottom: 12 }} />
                <Skeleton width="50%" height={13} style={{ marginBottom: 10 }} />
                <Skeleton width="60%" height={14} />
              </View>
              <Skeleton width={140} height={140} radius={12} />
            </View>
            <View style={[styles.cardBand, { flexDirection: rowDir, borderTopColor: d.divider }]}>
              <Skeleton width={28} height={28} radius={14} />
              <View style={[{ flex: 1 }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}>
                <Skeleton width="45%" height={14} style={{ marginBottom: 6 }} />
                <Skeleton width="65%" height={11} />
              </View>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // 2) Request failed: an explicit error with retry - NOT "register as a donor".
  if (loadState === "error") {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("dcTitle")} onBack={() => router.back()} />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Icon name="cloud-offline-outline" size={34} tone="secondary" style={{ marginBottom: 12 }} />
          <Text style={{ ...textStyle("button"), color: d.ink, textAlign: "center", marginBottom: 4 }}>
            {t("dcLoadErrorTitle")}
          </Text>
          <Text style={{ ...textStyle("body"), color: d.text2, textAlign: "center", marginBottom: 16 }}>
            {t("donorsLoadErrorBody")}
          </Text>
          <LargeButton label={t("retryLabel")} onPress={loadDonor} height={48} />
        </View>
      </View>
    );
  }

  // 3) Resolved, not a donor: the single "Register as a Donor" state.
  if (!donor) {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("dcTitle")} onBack={() => router.back()} />
        <View style={{ padding: 20 }}>
          <Text
            style={{
              ...textStyle("bodyLarge", "regular"),
              color: d.text2,
              marginBottom: 16,
              textAlign: align,
            }}
          >
            {t("registerDonorFirst")}
          </Text>
          <LargeButton
            label={t("registerAsDonor")}
            onPress={() => router.push("/(tabs)/profile")}
            height={52}
          />
        </View>
      </View>
    );
  }

  const eligible = donor.isAvailable !== false;
  // "Last verified" = the last partner scan of this card; before any scan, the day it was issued.
  const verifiedOn = fmt(
    donor.cardVerifiedAt ?? donor.cardIssuedAt ?? donor.createdAt,
  );
  const place = [donor.district, donor.province].filter(Boolean).join(", ");

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader
        title={t("dcTitle")}
        onBack={() => router.back()}
        right={
          shareEnabled ? (
            <Pressable
              onPress={share}
              disabled={sharing}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t("shareCard")}
              style={{ opacity: sharing ? 0.5 : 1 }}
            >
              <Icon name="share-outline" size="medium" tone="primary" />
            </Pressable>
          ) : undefined
        }
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.intro, { color: d.text2, textAlign: align }]}>
          {t("dcIntro")}
        </Text>

        <ViewShot ref={shotRef} options={{ format: "png", quality: 1 }}>
          <View
            style={[
              styles.card,
              { borderColor: d.border, backgroundColor: d.surface },
            ]}
          >
            <View
              style={[
                styles.cardTop,
                { backgroundColor: d.buttonBottom, flexDirection: rowDir },
              ]}
            >
              <View style={styles.logoTile}>
                <Icon symbol="bloodtype" size="large" tone="active" />
              </View>
              <View
                style={[
                  { flex: 1 },
                  isRTL ? { marginRight: 14 } : { marginLeft: 14 },
                ]}
              >
                <Text style={[styles.brand, { textAlign: align }]}>
                  {APP_NAME}
                </Text>
                <Text style={[styles.cardKind, { textAlign: align }]}>
                  {t("dcVerifiedCard").toUpperCase()}
                </Text>
              </View>
              <Icon symbol="verified" size={32} tone="white" />
            </View>

            <View style={[styles.cardBody, { flexDirection: rowDir }]}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.label, { color: d.muted, textAlign: align }]}
                >
                  {t("dcDonor").toUpperCase()}
                </Text>
                <Text
                  numberOfLines={2}
                  style={[styles.name, { color: d.ink, textAlign: align }]}
                >
                  {user?.name ?? donor.fullName}
                </Text>
                <View style={{ flexDirection: rowDir, marginTop: 14 }}>
                  <View
                    style={isRTL ? { marginLeft: 22 } : { marginRight: 22 }}
                  >
                    <Text
                      style={[
                        styles.label,
                        { color: d.muted, textAlign: align },
                      ]}
                    >
                      {t("dcGroup").toUpperCase()}
                    </Text>
                    <Text
                      style={[styles.group, { color: d.red, textAlign: align }]}
                    >
                      {donor.bloodType}
                    </Text>
                  </View>
                  <View style={{ flexShrink: 1 }}>
                    <Text
                      style={[
                        styles.label,
                        { color: d.muted, textAlign: align },
                      ]}
                    >
                      {t("dcDonorId").toUpperCase()}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.donorId,
                        { color: d.ink, textAlign: align },
                      ]}
                    >
                      {donorCode(donor)}
                    </Text>
                  </View>
                </View>
                <Text
                  style={[
                    styles.label,
                    { color: d.muted, marginTop: 14, textAlign: align },
                  ]}
                >
                  {t("dcCity").toUpperCase()}
                </Text>
                <Text style={[styles.city, { color: d.ink, textAlign: align }]}>
                  {place}
                </Text>
              </View>
              <View
                style={[
                  styles.qrBox,
                  { borderColor: d.border },
                  isRTL ? { marginRight: 14 } : { marginLeft: 14 },
                ]}
              >
                <QRCode
                  value={donor._id}
                  size={112}
                  backgroundColor="#FFFFFF"
                  color="#000000"
                />
              </View>
            </View>

            <View
              style={[
                styles.cardBand,
                {
                  flexDirection: rowDir,
                  backgroundColor: eligible ? d.okBg : d.warnBg,
                  borderTopColor: eligible ? d.okBorder : d.warnBorder,
                },
              ]}
            >
              <Icon
                name={eligible ? "shield-checkmark-outline" : "time-outline"}
                size="large"
                color={eligible ? d.okIcon : d.warnIcon}
              />
              <View
                style={[
                  { flex: 1 },
                  isRTL ? { marginRight: 14 } : { marginLeft: 14 },
                ]}
              >
                <Text
                  style={[
                    styles.bandTitle,
                    {
                      color: eligible ? d.okText : d.warnText,
                      textAlign: align,
                    },
                  ]}
                >
                  {eligible ? t("eligibleToDonate") : t("notEligibleYet")}
                </Text>
                {!eligible && donor.nextAvailableDate ? (
                  <Text
                    style={[
                      styles.bandSub,
                      { color: d.warnText, textAlign: align },
                    ]}
                  >
                    {t("dcNextEligible").replace(
                      "{date}",
                      fmt(donor.nextAvailableDate),
                    )}
                  </Text>
                ) : !!verifiedOn ? (
                  <Text
                    style={[
                      styles.bandSub,
                      {
                        color: eligible ? d.okText : d.warnText,
                        textAlign: align,
                      },
                    ]}
                  >
                    {t("dcLastVerified")
                      .replace("{date}", verifiedOn)
                      .toUpperCase()}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        </ViewShot>

        <Card style={{ marginTop: 14, overflow: "hidden" }}>
          <View style={[styles.infoRow, { flexDirection: rowDir }]}>
            <Text style={[styles.infoKey, { color: d.muted }]}>
              {t("dcDonationsRecorded")}
            </Text>
            <Text style={[styles.infoVal, { color: d.ink }]}>
              {donor.livesSaved ?? 0}
            </Text>
          </View>
          <View
            style={[
              styles.infoRow,
              {
                flexDirection: rowDir,
                borderTopWidth: 1,
                borderTopColor: d.divider,
              },
            ]}
          >
            <Text style={[styles.infoKey, { color: d.muted }]}>
              {t("dcCardIssued")}
            </Text>
            <Text style={[styles.infoVal, { color: d.ink }]}>
              {fmt(donor.cardIssuedAt ?? donor.createdAt)}
            </Text>
          </View>
        </Card>

        <View style={[styles.btnRow, { flexDirection: rowDir }]}>
          <LargeButton
            variant="outline"
            label={saving ? t("preparingLabel") : t("dcSaveToPhone")}
            disabled={saving}
            height={56}
            icon={<Icon name="download-outline" size="medium" tone="primary" />}
            onPress={saveToPhone}
            style={{ flex: 1 }}
          />
          <LargeButton
            label={t("dcShowLargeQr")}
            height={56}
            icon={<Icon name="qr-code-outline" size="medium" tone="white" />}
            onPress={() => setBigQr(true)}
            style={{ flex: 1 }}
          />
        </View>
      </ScrollView>

      <Modal
        visible={bigQr}
        transparent
        animationType="fade"
        onRequestClose={() => setBigQr(false)}
      >
        <Pressable
          style={[styles.qrOverlay, { backgroundColor: d.scrim }]}
          onPress={() => setBigQr(false)}
        >
          <View style={styles.qrBig}>
            <QRCode
              value={donor._id}
              size={260}
              backgroundColor="#FFFFFF"
              color="#000000"
            />
            <Text
              style={{
                ...textStyle("bodyLarge", "semibold", "mono"),
                color: "#101418",
                marginTop: 16,
              }}
            >
              {donorCode(donor)}
            </Text>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: {
    ...textStyle("body"),
    marginBottom: 16,
  },
  card: { borderRadius: 26, borderWidth: 1, overflow: "hidden" },
  cardTop: { alignItems: "center", paddingHorizontal: 18, paddingVertical: 16 },
  logoTile: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  brand: {
    ...textStyle("h3"),
    color: "#FFFFFF",
  },
  cardKind: {
    ...textStyle("bodySmall", "medium", "mono"),
    color: "rgba(255,255,255,0.85)",
    marginTop: 1,
  },
  cardBody: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 20,
    alignItems: "flex-start",
  },
  label: {
    ...textStyle("bodySmall", "medium", "mono"),
  },
  name: { ...textStyle("h3"), marginTop: 4 },
  group: { ...textStyle("h2", "semibold", "mono"), marginTop: 2 },
  donorId: {
    ...textStyle("body", "semibold", "mono"),
    marginTop: 7,
  },
  city: { ...textStyle("bodyLarge"), marginTop: 4 },
  qrBox: {
    width: 140,
    height: 140,
    borderRadius: 18,
    borderWidth: 1,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  cardBand: {
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderTopWidth: 1,
  },
  bandTitle: { ...textStyle("bodyLarge", "semibold") },
  bandSub: {
    ...textStyle("bodySmall", "medium", "mono"),
    marginTop: 2,
  },
  infoRow: {
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  infoKey: { ...textStyle("bodyLarge", "regular") },
  infoVal: { ...textStyle("button") },
  btnRow: { gap: 12, marginTop: 16 },
  qrOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  qrBig: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
  },
});

// Donor-only screen: reached by deep link / notification link / router.push
// while Seeker mode is active, it shows a mode-switch prompt instead of the
// donor UI (see components/RequireMode.tsx).
export default function DonorCard() {
  return (
    <RequireAuth>
      <RequireMode mode="donor">
        <DonorCardScreen />
      </RequireMode>
    </RequireAuth>
  );
}
