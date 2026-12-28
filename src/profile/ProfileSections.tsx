// The part of Profile that changes with the mode: the donor card, the invitation to
// register, or where requests are made for.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import AppText from "../components/AppText";
import Icon from "../components/Icon";
import Skeleton from "../components/Skeleton";
import { LargeButton } from "../components/DesignKit";
import { SettingsRow, SettingsSection } from "../components/SettingsKit";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import { addressText, primaryAddress, type DonorSummary, type SavedAddresses } from "./profileModel";

function useSide() {
  const { t, isRTL } = useLanguage();
  return { t, isRTL, align: (isRTL ? "right" : "left") as "left" | "right", row: (isRTL ? "row-reverse" : "row") as "row" | "row-reverse" };
}

export function AddressesRow({ addresses, onPress }: { addresses: SavedAddresses; onPress: () => void }) {
  const { t } = useSide();
  return (
    <SettingsRow
      testID="profile-addresses"
      symbol="locationOn"
      label={t("manageAddressesLabel")}
      value={addresses?.length ? t("savedCountTemplate").replace("{n}", String(addresses.length)) : undefined}
      onPress={onPress}
      last
    />
  );
}

export function DonorIdentity({ donor, onCard, onEdit, children }: { donor: DonorSummary; onCard: () => void; onEdit: () => void; children: React.ReactNode }) {
  const d = useDesign();
  const { t, isRTL, align, row } = useSide();
  const place = [donor.district, donor.province].filter(Boolean).join(isRTL ? "، " : ", ");
  return (
    <SettingsSection title={t("identitySectionLabel")}>
      <LinearGradient testID="profile-donor-card" colors={[d.buttonTop, d.buttonBottom, "#075A4B"]} locations={[0, 0.6, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.donor}>
        <View pointerEvents="none" style={[styles.drop, isRTL ? { left: -44 } : { right: -44 }]}>
          <Icon symbol="bloodtype" size={190} color="rgba(255,255,255,0.1)" />
        </View>
        <View style={{ flexDirection: row, alignItems: "center", gap: 16 }}>
          <View style={styles.group}>
            <AppText variant="h1" maxFontSizeMultiplier={1} adjustsFontSizeToFit numberOfLines={1} style={styles.groupText}>{`\u200E${(donor.bloodType ?? "").replace("-", "−")}\u200E`}</AppText>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="h3" style={{ color: "#FFFFFF", textAlign: align }}>{t("digitalDonorCard")}</AppText>
            {!!place && <AppText variant="body" style={{ color: "#E3F5F0", textAlign: align, marginTop: 2 }}>{place}</AppText>}
          </View>
        </View>
        <Pressable testID="profile-view-card" onPress={onCard} accessibilityRole="button" style={({ pressed }) => [styles.cardButton, { flexDirection: row, opacity: pressed ? 0.85 : 1 }]}>
          <Icon symbol="badge" size={20} color="#075A4B" />
          <AppText variant="button" style={{ color: "#075A4B" }}>{t("profViewCard")}</AppText>
        </Pressable>
      </LinearGradient>
      <SettingsRow testID="profile-edit-donor" symbol="editNote" label={t("editDonorProfile")} hint={t("profEditDonorHint")} onPress={onEdit} />
      {children}
    </SettingsSection>
  );
}

export function DonorInvitation({ onRegister }: { onRegister: () => void }) {
  const d = useDesign();
  const { t, isRTL, align } = useSide();
  return (
    <SettingsSection title={t("becomeDonorTitle")}>
      <View style={styles.message}>
        <View style={[styles.bigTile, { backgroundColor: d.redTint, alignSelf: isRTL ? "flex-end" : "flex-start" }]}>
          <Icon symbol="volunteerActivism" size={27} color={d.red} />
        </View>
        <AppText variant="h3" style={{ color: d.ink, textAlign: align, marginTop: 14 }}>{t("profInviteTitle")}</AppText>
        <AppText variant="body" style={{ color: d.text2, textAlign: align, marginTop: 6, marginBottom: 16 }}>{t("profInviteBody")}</AppText>
        <LargeButton label={t("profRegister")} onPress={onRegister} />
      </View>
    </SettingsSection>
  );
}

export function DonorLoading() {
  const d = useDesign();
  const { t, row } = useSide();
  return (
    <SettingsSection title={t("identitySectionLabel")}>
      <View testID="profile-donor-loading" accessible accessibilityState={{ busy: true }} accessibilityLabel={t("loading")} style={{ padding: 18 }}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 16 }}>
          <Skeleton width={78} height={78} radius={18} />
          <View style={{ flex: 1, gap: 10 }}>
            <Skeleton width="80%" />
            <Skeleton width="55%" height={12} />
          </View>
        </View>
        <Skeleton height={46} radius={23} style={{ marginTop: 16 }} />
      </View>
      {[0, 1].map((i) => (
        <View key={i} style={{ flexDirection: row, alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: d.divider }}>
          <Skeleton width={40} height={40} radius={12} />
          <Skeleton width="50%" height={14} />
        </View>
      ))}
    </SettingsSection>
  );
}

export function DonorFailed({ onRetry, children }: { onRetry: () => void; children: React.ReactNode }) {
  const d = useDesign();
  const { t } = useSide();
  return (
    <SettingsSection title={t("identitySectionLabel")}>
      <View testID="profile-donor-failed" style={[styles.message, { alignItems: "center", borderBottomWidth: 1, borderBottomColor: d.divider }]}>
        <View style={[styles.bigTile, { backgroundColor: d.warnBg, borderRadius: 26 }]}>
          <Icon name="cloud-offline-outline" size={27} color={d.warnIcon} />
        </View>
        <AppText variant="h3" style={{ color: d.ink, textAlign: "center", marginTop: 12 }}>{t("profLoadFailedTitle")}</AppText>
        <AppText variant="body" style={{ color: d.text2, textAlign: "center", marginTop: 4, marginBottom: 16 }}>{t("profLoadFailedBody")}</AppText>
        <LargeButton label={t("profTryAgain")} variant="outline" onPress={onRetry} style={{ alignSelf: "stretch" }} />
      </View>
      {children}
    </SettingsSection>
  );
}

export function RequestDetails({ addresses, children }: { addresses: SavedAddresses; children: React.ReactNode }) {
  const d = useDesign();
  const { t, align } = useSide();
  const primary = primaryAddress(addresses);
  return (
    <SettingsSection title={t("profRequestDetails")}>
      {addresses !== null && (
        <>
          <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[styles.map, { backgroundColor: d.tealTint }]}>
            <Svg width="100%" height="100%" viewBox="0 0 358 92" preserveAspectRatio="xMidYMid slice">
              {["M-10 70 C60 40 110 90 180 52 S300 20 370 44", "M70 -10 L110 100", "M250 -10 L224 100"].map((p) => (
                <Path key={p} d={p} stroke={d.dark ? d.border : "#BFE3D8"} strokeWidth={9} strokeLinecap="round" fill="none" />
              ))}
              {["M-10 18 L120 26", "M240 78 L370 84"].map((p) => (
                <Path key={p} d={p} stroke={d.dark ? d.border : "#BFE3D8"} strokeWidth={5} strokeLinecap="round" fill="none" />
              ))}
            </Svg>
            <View style={[styles.pin, { backgroundColor: d.buttonBottom, borderColor: d.surface }]}>
              <Icon symbol="locationOn" size={22} color="#FFFFFF" />
            </View>
          </View>
          <View testID="profile-primary-address" style={[styles.address, { borderBottomColor: d.divider }]}>
            {addresses === undefined ? (
              <>
                <Skeleton width="35%" height={12} />
                <Skeleton width="80%" style={{ marginTop: 10 }} />
              </>
            ) : (
              <>
                {!!primary && <AppText variant="label" weight="semibold" style={{ color: d.teal, textAlign: align }}>{t("profPrimaryAddress")}</AppText>}
                <AppText variant="h4" style={{ color: d.ink, textAlign: align }}>{primary ? addressText(primary) : t("profNoAddress")}</AppText>
                <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align, marginTop: 3 }}>{t(primary ? "profPrimaryAddressHint" : "profNoAddressHint")}</AppText>
              </>
            )}
          </View>
        </>
      )}
      {children}
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  donor: { padding: 18, paddingBottom: 16, overflow: "hidden" },
  drop: { position: "absolute", top: -26 },
  group: { width: 78, height: 78, borderRadius: 18, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  groupText: { color: "#D12B45", textAlign: "center" },
  cardButton: { marginTop: 16, minHeight: 46, borderRadius: 30, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", gap: 8 },
  message: { paddingVertical: 20, paddingHorizontal: 18 },
  bigTile: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  map: { height: 92, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  pin: { position: "absolute", width: 44, height: 44, borderRadius: 22, borderWidth: 4, alignItems: "center", justifyContent: "center" },
  address: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
});
