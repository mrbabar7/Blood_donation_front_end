// The Digital Donor Card itself: what is shown on the screen and saved or shared as a picture.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import QRCode from "react-native-qrcode-svg";
import AppText from "../components/AppText";
import Icon from "../components/Icon";
import Skeleton from "../components/Skeleton";
import { APP_NAME } from "../constants/brand";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import type { MyDonor } from "./donorDetails";

/** The card keeps its colours in dark mode, so it always looks the same to hospital staff. */
const GREEN = ["#0D8772", "#0B806B", "#075A4B"] as const;
const INK = "#122C28";

export default function DonorCardFace({ donor, city, onQr, picture = false }: { donor: MyDonor; city: string; onQr: () => void; /** Being made into a picture: nothing on it can be tapped. */ picture?: boolean }) {
  const { t, isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const fact = (label: string, value: string) => (
    <View style={{ flexShrink: 1 }}>
      <AppText variant="label" weight="medium" style={{ color: "#D3F4ED", textAlign: align }}>{label}</AppText>
      <AppText variant="h4" style={{ color: "#FFFFFF", textAlign: align }}>{value}</AppText>
    </View>
  );
  return (
    <LinearGradient testID="donor-card" colors={GREEN} locations={[0, 0.45, 1]} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={styles.card}>
      <View pointerEvents="none" style={[styles.drop, isRTL ? { left: -90 } : { right: -90 }]}>
        <Icon symbol="bloodtype" size={300} color="rgba(255,255,255,0.09)" />
      </View>
      <View style={styles.top}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
          <Icon symbol="bloodtype" size={24} color="#FFFFFF" />
          <AppText variant="button" style={{ color: "#FFFFFF" }}>{APP_NAME}</AppText>
        </View>
        <View style={{ flexDirection: row, alignItems: "flex-end", gap: 12, marginTop: 22 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="label" weight="medium" style={{ color: "#D3F4ED", textAlign: align }}>{t("profRegisteredDonor")}</AppText>
            <AppText variant="h2" numberOfLines={2} style={{ color: "#FFFFFF", textAlign: align }}>{donor.fullName ?? ""}</AppText>
          </View>
          <View style={styles.group}>
            <AppText variant="h1" maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: "#D12B45", textAlign: "center" }}>{`\u200E${(donor.bloodType ?? "").replace("-", "−")}\u200E`}</AppText>
          </View>
        </View>
        <View style={{ flexDirection: row, flexWrap: "wrap", columnGap: 28, rowGap: 8, marginTop: 18 }}>
          {donor.donorCode ? fact(t("dcDonorId"), `\u200E${donor.donorCode}\u200E`) : null}
          {city ? fact(t("dcCity"), city) : null}
        </View>
      </View>
      <Pressable testID="donor-card-qr" onPress={onQr} disabled={picture} accessibilityRole="button" accessibilityLabel={t("dcShowLargeQr")} style={({ pressed }) => [styles.qr, { flexDirection: row, opacity: pressed ? 0.9 : 1 }]}>
        <QRCode value={donor._id} size={120} backgroundColor="#FFFFFF" color="#000000" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="button" style={{ color: INK, textAlign: align }}>{t("dcQrTitle")}</AppText>
          {picture ? null : <AppText variant="label" weight="regular" style={{ color: "#546966", textAlign: align, marginTop: 4 }}>{t("dcTapLarger")}</AppText>}
        </View>
      </Pressable>
    </LinearGradient>
  );
}

/** Stands in for the page while it loads, with the same outline. */
export function DonorCardSkeleton() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  const side = isRTL ? "flex-end" : "flex-start";
  return (
    <View testID="donor-card-loading" accessible accessibilityState={{ busy: true }} accessibilityLabel={t("loading")}>
      <View style={[styles.card, { backgroundColor: d.surface, borderWidth: 1, borderColor: d.border }]}>
        <View style={[styles.top, { alignItems: side }]}>
          <Skeleton width="45%" height={18} />
          <View style={{ flexDirection: row, alignItems: "flex-end", alignSelf: "stretch", gap: 12, marginTop: 24 }}>
            <View style={{ flex: 1, gap: 10, alignItems: side }}>
              <Skeleton width="50%" height={12} />
              <Skeleton width="75%" height={24} />
            </View>
            <Skeleton width={76} height={60} radius={18} />
          </View>
          <Skeleton width="65%" height={16} style={{ marginTop: 24 }} />
        </View>
        <View style={[styles.qr, { flexDirection: row, backgroundColor: "transparent" }]}>
          <Skeleton width={120} height={120} radius={12} />
          <Skeleton height={16} style={{ flex: 1 }} />
        </View>
      </View>
      <Skeleton height={66} radius={14} style={{ marginTop: 14 }} />
      <Skeleton height={120} radius={20} style={{ marginTop: 12 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 26, overflow: "hidden" },
  drop: { position: "absolute", top: -50 },
  top: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 18 },
  group: { backgroundColor: "#FFFFFF", borderRadius: 18, minWidth: 76, minHeight: 60, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  qr: { backgroundColor: "#FFFFFF", marginHorizontal: 14, marginBottom: 14, borderRadius: 18, padding: 16, gap: 16, alignItems: "center" },
});
