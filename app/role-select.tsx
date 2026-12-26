import React from "react";
import { View, Text, StyleSheet, Pressable, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRole } from "../src/context/RoleContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";
import { LinearGradient } from "expo-linear-gradient";
import { cardDepth } from "../src/theme/depth";
import AppButton from "../src/components/AppButton";
import { useOrgText } from "../src/i18n/organizationTranslations";
import { enterServicesMode, leaveServicesMode } from "../src/organizations/appMode";
import { resetTo } from "../src/navigation/stackReset";

// Role select — measured from the redesign PDF (screen 04).
export default function RoleSelect() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { setRole, role } = useRole();
  const alert = useAlert();
  const { t: orgT } = useOrgText();
  const [selected, setSelected] = React.useState<"donor" | "seeker" | "services" | null>(role);
  const [submitting, setSubmitting] = React.useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const confirm = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    try {
      // "Other Services" is a third mode beside Donor and Seeker: it keeps any saved
      // Donor/Seeker role so switching back returns there.
      if (selected === "services") {
        await enterServicesMode();
        resetTo(router, "/organization");
      } else {
        await leaveServicesMode();
        await setRole(selected);
        resetTo(router, "/(tabs)/home");
      }
    } catch (err: any) {
      // Persisting the role failed — stay on this screen so the user can retry.
      alert(t("errorTitle"), err?.message || t("somethingWentWrongTryAgain"));
    } finally {
      setSubmitting(false);
    }
  };

  const options: { key: "donor" | "seeker" | "services"; title: string; body: string }[] = [
    { key: "donor", title: t("wantToDonate"), body: t("wantToDonateDesc") },
    { key: "seeker", title: t("needBlood"), body: t("needBloodDesc") },
    { key: "services", title: orgT("servicesRoleTitle"), body: orgT("servicesRoleDesc") },
  ];

  const ctaLabel =
    selected === "donor"
      ? t("continueAsDonor")
      : selected === "seeker"
        ? t("continueAsSeeker")
        : selected === "services"
          ? orgT("continueToServices")
          : t("continueLabel");

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <LinearGradient pointerEvents="none" colors={[d.glow, d.canvas]} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.5 }} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 320 }} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 16, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("whatBringsYouHere")}</Text>
        <Text style={[styles.subtitle, { color: d.text2, textAlign: align }]}>{t("switchRolesAnytime")}</Text>

        {options.map((o) => {
          const active = selected === o.key;
          const isDonor = o.key === "donor";
          const isServices = o.key === "services";
          return (
            <Pressable
              key={o.key}
              onPress={() => setSelected(o.key)}
              disabled={submitting}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled: submitting }}
              style={[
                styles.card,
                cardDepth(d.dark, 2),
                {
                  flexDirection: rowDir,
                  backgroundColor: d.surface,
                  borderColor: active ? d.teal : d.border,
                  borderWidth: active ? 2 : 1,
                },
              ]}
            >
              <View style={[styles.tile, cardDepth(d.dark, 1), { backgroundColor: isServices ? d.indigo : isDonor ? d.teal : d.red, overflow: "hidden" }]}>
                <LinearGradient
                  pointerEvents="none"
                  colors={isServices ? [d.indigo, d.indigo] : isDonor ? [d.logoTop, d.logoBottom] : ["#EA5D72", d.red]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <Icon symbol={isServices ? "apartment" : isDonor ? "volunteerActivism" : "emergency"} size="medium" color="#FFFFFF" />
              </View>
              <View style={[{ flex: 1 }, isRTL ? { marginRight: 14, marginLeft: 10 } : { marginLeft: 14, marginRight: 10 }]}>
                <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{o.title}</Text>
                <Text style={[styles.cardBody, { color: d.text2, textAlign: align }]}>{o.body}</Text>
              </View>
              {active ? (
                <View style={styles.mark}>
                  <Icon symbol="checkCircle" size="medium" tone="active" />
                </View>
              ) : (
                <View style={[styles.mark, styles.radio, { borderColor: d.dot }]} />
              )}
            </Pressable>
          );
        })}

        <View style={[styles.note, { flexDirection: rowDir, backgroundColor: d.surface, borderColor: d.borderSoft }]}>
          <View style={{ marginTop: 1 }}>
            <Icon symbol="lock" size="small" color={d.indigo} />
          </View>
          <Text style={[styles.noteText, { color: d.text2, textAlign: align }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
            {t("roleContactNote")}
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: d.divider, paddingBottom: Math.max(insets.bottom, 12) + 14 }]}>
        <AppButton
          label={ctaLabel}
          onPress={confirm}
          disabled={!selected}
          isLoading={submitting}
          loadingLabel={t("pleaseWait")}
        />
        <Text style={[styles.caption, { color: d.muted }]}>{t("roleSameAccount")}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...textStyle("h1"), fontSize: 30, lineHeight: 38 },
  subtitle: { ...textStyle("bodyLarge", "regular"), marginTop: 8, marginBottom: 20 },
  card: { borderRadius: 20, padding: 18, marginBottom: 12, alignItems: "flex-start" },
  tile: { width: 48, height: 48, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  cardTitle: { ...textStyle("h3") },
  cardBody: { ...textStyle("body"), marginTop: 6 },
  mark: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  radio: { borderRadius: 12, borderWidth: 1.5 },
  note: { alignItems: "flex-start", borderWidth: 1, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 14, marginTop: 10 },
  noteText: { flex: 1, ...textStyle("label", "regular") },
  footer: { paddingHorizontal: 24, paddingTop: 16 },
  caption: { ...textStyle("bodySmall"), textAlign: "center", marginTop: 12 },
});
