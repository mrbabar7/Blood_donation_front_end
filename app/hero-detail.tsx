import React, { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { heroesApi, type Hero } from "../src/api/heroes";
import AppText from "../src/components/AppText";
import { DetailHeader, LargeButton } from "../src/components/DesignKit";
import HeroPhoto from "../src/components/HeroPhoto";
import Icon from "../src/components/Icon";
import { SettingsCard, SettingsFailed, SettingsHeading, SettingsRow, SettingsSection, settingsPage } from "../src/components/SettingsKit";
import Skeleton from "../src/components/Skeleton";
import { useAlert } from "../src/context/AlertContext";
import { useLanguage } from "../src/context/LanguageContext";
import { cardDepth } from "../src/theme/depth";
import { useDesign } from "../src/theme/redesign";

// A dialable number: optional leading +, 7-15 digits. Mirrors the server's check.
function dialable(raw?: string | null): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const digits = s.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return (s.startsWith("+") ? "+" : "") + digits;
}

type State = { status: "loading" | "failed" | "gone" } | { status: "ready"; hero: Hero };

export default function HeroDetail() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { heroId } = useLocalSearchParams<{ heroId?: string }>();
  const id = Array.isArray(heroId) ? heroId[0] : heroId;
  const [state, setState] = useState<State>({ status: "loading" });
  const align = isRTL ? "right" : "left";

  const load = useCallback(() => {
    if (!id) return setState({ status: "gone" });
    setState({ status: "loading" });
    heroesApi
      .get(id)
      .then((res) => setState({ status: "ready", hero: res.data.hero }))
      .catch((err) => setState({ status: [400, 404].includes(err?.response?.status) ? "gone" : "failed" }));
  }, [id]);
  useEffect(load, [load]);

  const hero = state.status === "ready" ? state.hero : null;
  const phone = dialable(hero?.contact);
  const callNow = () => Linking.openURL(`tel:${phone}`).catch(() => alert(t("errorTitle"), t("heroCallFailed")));
  const share = () => {
    if (hero) Share.share({ title: hero.name, message: `${hero.name}\n${hero.address}\n\n${hero.shortDescription}` }).catch(() => {});
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader
        title={t("ourHeroes")}
        onBack={() => router.back()}
        right={
          hero ? (
            <Pressable onPress={share} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("heroShare")} style={[styles.share, cardDepth(d.dark, 1), { backgroundColor: d.surface, borderColor: d.border }]}>
              <Icon name="share-social-outline" size={20} tone="primary" />
            </Pressable>
          ) : undefined
        }
      />
      <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
        {state.status === "loading" ? (
          <View testID="hero-loading" accessible accessibilityLabel={t("loadingPage")} style={{ gap: 12, alignItems: isRTL ? "flex-end" : "flex-start" }}>
            <Skeleton height={230} radius={24} />
            <Skeleton width="58%" height={24} />
            <Skeleton width="42%" height={14} />
            <Skeleton height={12} style={{ marginTop: 16 }} />
            <Skeleton height={12} />
            <Skeleton width="70%" height={12} />
          </View>
        ) : state.status === "failed" ? (
          <SettingsCard>
            <SettingsFailed testID="hero-failed" title={t("heroLoadError")} body={t("setLoadFailedBody")} onRetry={load} />
          </SettingsCard>
        ) : !hero ? (
          <View testID="hero-gone" style={styles.gone}>
            <View style={[styles.goneTile, { backgroundColor: d.tealTint }]}>
              <Icon symbol="person" size={30} color={d.teal} />
            </View>
            <AppText variant="h3" style={{ color: d.ink, textAlign: "center" }}>{t("heroNotFound")}</AppText>
            <LargeButton label={t("heroBackToList")} variant="outline" onPress={() => router.back()} style={{ alignSelf: "stretch", marginTop: 8 }} />
          </View>
        ) : (
          <>
            <HeroPhoto uri={hero.imageUrl} name={hero.name} iconSize={72} style={styles.photo} />
            <AppText variant="h2" accessibilityRole="header" style={{ color: d.ink, textAlign: align, marginTop: 18 }}>{hero.name}</AppText>
            <AppText variant="body" style={{ color: d.text2, textAlign: align, marginTop: 2 }}>{hero.address}</AppText>

            <View style={{ marginTop: 24 }}>
              <SettingsHeading>{t("heroAbout")}</SettingsHeading>
              <AppText variant="body" style={{ color: d.text2, textAlign: align, marginHorizontal: 4 }}>{hero.fullDescription || hero.shortDescription}</AppText>
            </View>

            {hero.specialties?.length ? (
              <View style={{ marginTop: 24 }}>
                <SettingsHeading>{t("heroSpecialties")}</SettingsHeading>
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", gap: 8 }}>
                  {hero.specialties.map((s) => (
                    <View key={s} style={[styles.chip, { backgroundColor: d.tealTint }]}>
                      <AppText variant="label" weight="semibold" style={{ color: d.teal }}>{s}</AppText>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {hero.activities?.length ? (
              <SettingsSection title={t("heroActivities")}>
                {hero.activities.map((a, i) => (
                  <SettingsRow key={`${i}-${a}`} symbol="taskAlt" label={a} last={i === hero.activities.length - 1} />
                ))}
              </SettingsSection>
            ) : null}
          </>
        )}
      </ScrollView>
      {phone ? (
        <View style={[styles.bar, { backgroundColor: d.surface, borderTopColor: d.border, paddingBottom: 12 + insets.bottom }]}>
          <LargeButton label={t("heroContactNow")} onPress={callNow} icon={<Icon name="call-outline" size={20} color="#FFFFFF" />} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  share: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  photo: { width: "100%", height: 230, borderRadius: 24 },
  chip: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  bar: { borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 12 },
  gone: { alignItems: "center", gap: 8, paddingTop: 56, paddingHorizontal: 12 },
  goneTile: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 6 },
});
