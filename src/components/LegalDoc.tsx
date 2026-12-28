import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { BottomInset } from "./StickyFooter";
import { useRouter } from "expo-router";
import { miscApi } from "../api/misc";
import { legalDocument, type LegalKind, type PublishedPage } from "../content/legalText";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { cardDepth } from "../theme/depth";
import { useDesign } from "../theme/redesign";
import AppText from "./AppText";
import { DetailHeader } from "./DesignKit";
import Icon from "./Icon";
import { SettingsCard, SettingsFailed, SettingsNote, settingsPage } from "./SettingsKit";
import Skeleton from "./Skeleton";

const TABS: { kind: LegalKind; label: TranslationKey; title: TranslationKey; route: "/legal/terms" | "/legal/privacy" }[] = [
  { kind: "terms", label: "legalTabTerms", title: "termsTitle", route: "/legal/terms" },
  { kind: "privacy", label: "legalTabPrivacy", title: "privacyTitle", route: "/legal/privacy" },
];

type State = { status: "loading" | "failed" } | { status: "ready"; page: PublishedPage };

/** Terms & Conditions and Privacy Policy: Admin's published text, or the one in the app. */
export default function LegalDoc({ kind }: { kind: LegalKind }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(() => {
    let alive = true;
    setState({ status: "loading" });
    miscApi
      .getPage(kind)
      .then((res) => alive && setState({ status: "ready", page: res.data.page }))
      // Not found: Admin has published nothing, so the app's own text applies. Any other
      // failure says so, because a newer published text may exist.
      .catch((err) => alive && setState(err?.response?.status === 404 ? { status: "ready", page: null } : { status: "failed" }));
    return () => {
      alive = false;
    };
  }, [kind]);
  useEffect(load, [load]);

  const doc = useMemo(() => (state.status === "ready" ? legalDocument(kind, language, state.page) : null), [state, kind, language]);
  const title = t(TABS.find((tab) => tab.kind === kind)!.title);
  const updated = doc?.updated
    ? t("legalUpdated").replace("{date}", new Date(doc.updated).toLocaleDateString(language === "ur" ? "ur-PK" : "en-GB", { day: "numeric", month: "long", year: "numeric" }))
    : undefined;
  // An English text keeps its own direction on the Urdu page
  const align = doc?.language === "ur" ? "right" : "left";
  const direction = { textAlign: align, writingDirection: doc?.language === "ur" ? "rtl" : "ltr" } as const;

  const share = () => {
    if (!doc) return;
    Share.share({ title, message: [title, updated, ...doc.sections.map((s) => [s.title, ...s.body].filter(Boolean).join("\n"))].filter(Boolean).join("\n\n") }).catch(() => {});
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader
        title={title}
        subtitle={updated}
        onBack={() => router.back()}
        right={
          doc ? (
            <Pressable testID="legal-share" onPress={share} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("heroShare")} style={[styles.share, cardDepth(d.dark, 1), { backgroundColor: d.surface, borderColor: d.border }]}>
              <Icon name="share-social-outline" size={20} tone="primary" />
            </Pressable>
          ) : undefined
        }
      />
      <View accessibilityRole="tablist" style={[styles.tabs, { flexDirection: isRTL ? "row-reverse" : "row", backgroundColor: d.surface, borderColor: d.border }]}>
        {TABS.map((tab) => {
          const on = tab.kind === kind;
          return (
            <Pressable key={tab.kind} testID={`legal-${tab.kind}`} onPress={() => !on && router.replace(tab.route)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={({ pressed }) => [styles.tab, { backgroundColor: on ? d.buttonBottom : "transparent", opacity: pressed ? 0.8 : 1 }]}>
              <AppText variant="label" weight="semibold" style={{ color: on ? "#FFFFFF" : d.text2 }}>{t(tab.label)}</AppText>
            </Pressable>
          );
        })}
      </View>

      <ScrollView key={kind} contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
        {state.status === "failed" ? (
          <View style={{ marginTop: 14 }}>
            <SettingsCard>
              <SettingsFailed testID="legal-failed" title={t("legalLoadFailed")} body={t("setLoadFailedBody")} onRetry={load} />
            </SettingsCard>
          </View>
        ) : !doc ? (
          <View testID="legal-loading" accessible accessibilityLabel={t("loadingPage")} style={{ alignItems: isRTL ? "flex-end" : "flex-start" }}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ alignSelf: "stretch", alignItems: isRTL ? "flex-end" : "flex-start", gap: 9, marginTop: 24 }}>
                <Skeleton width="48%" height={18} />
                <Skeleton height={12} />
                <Skeleton height={12} />
                <Skeleton width="62%" height={12} />
              </View>
            ))}
          </View>
        ) : (
          <>
            {doc.language !== language ? <SettingsNote symbol="info" style={{ marginTop: 14 }}>{t("legalEnglishOnly")}</SettingsNote> : null}
            {doc.sections.map((s, i) => (
              <View key={i} style={{ marginTop: 22, gap: 8 }}>
                {s.title ? <AppText variant="h4" accessibilityRole="header" style={[{ color: d.ink }, direction]}>{s.title}</AppText> : null}
                {s.body.map((text, j) => (
                  <AppText key={j} variant="body" style={[{ color: d.text2 }, direction]}>{text}</AppText>
                ))}
              </View>
            ))}
          </>
        )}
        <BottomInset />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  share: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  tabs: { marginHorizontal: 16, marginTop: 6, marginBottom: 2, padding: 4, borderRadius: 18, borderWidth: 1 },
  tab: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
