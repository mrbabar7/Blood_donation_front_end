import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Share,
} from "react-native";
import { useRouter } from "expo-router";
import { APP_NAME } from "../constants/brand";
import { miscApi } from "../api/misc";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { Card, DetailHeader } from "./DesignKit";
import { textStyle, textScale } from "../theme/typography";
import Icon from "./Icon";

export type LegalKind = "terms" | "privacy";
type Section = { title: string; body: string[] };

// Bundled fallback — shown only until an admin publishes real, lawyer-reviewed
// text for the "terms" / "privacy" page in the admin dashboard's Content (CMS)
// screen. Left in English on purpose: legal clauses should get a professional
// translation review before an Urdu version ships. Have the English reviewed by
// a lawyer and publish it via the CMS to replace this.
const FALLBACK_UPDATED = "2026-08-12";
const fallback: Record<LegalKind, Section[]> = {
  terms: [
    {
      title: "Acceptance of terms",
      body: [
        `By creating an account you agree to coordinate blood donation through ${APP_NAME} in good faith, and to provide accurate information about your health, blood group and location.`,
        "The platform facilitates contact between donors, patients and facilities. It does not perform medical screening; the collecting facility remains responsible for all clinical checks.",
      ],
    },
    {
      title: "Eligibility to donate",
      body: [
        "Donors must be between 18 and 65 years old and meet the eligibility criteria of the facility where the donation takes place.",
      ],
    },
    {
      title: "User responsibilities",
      body: [
        "No harassment, false requests, or misuse of contact information shared through the platform. Violations may result in suspension.",
      ],
    },
    {
      title: "Privacy & data use",
      body: [
        "How we collect, use and protect your information is described in our Privacy policy.",
      ],
    },
    {
      title: "Limitation of liability",
      body: [
        `${APP_NAME} facilitates connections between donors and seekers but cannot guarantee availability, response time or donation outcomes. It is not a substitute for professional medical services or emergency care.`,
      ],
    },
    {
      title: "Changes to these terms",
      body: [
        "We may update these terms from time to time. When we do, the date at the top of this page changes, and continued use of the app means you accept the update.",
      ],
    },
  ],
  privacy: [
    {
      title: "What we collect",
      body: [
        "Name, contact details, blood group, and approximate location — only what's needed to match donors and seekers safely.",
      ],
    },
    {
      title: "How your contact info is shared",
      body: [
        "Phone numbers stay hidden until the seeker and the donor have a confirmed arrangement. Chat and calls happen inside the app.",
      ],
    },
    {
      title: "Data storage & security",
      body: [
        "Data is encrypted in transit. Sensitive fields are visible only to you and, where required, verified partner facilities.",
      ],
    },
    {
      title: "Your rights",
      body: [
        "You can request a copy of your data or delete your account at any time from Profile → Privacy & data.",
      ],
    },
    {
      title: "Third parties",
      body: [
        "We never sell personal data. Limited data is shared with partner hospitals and blood banks only for services you ask them for.",
      ],
    },
  ],
};

// Admin-written CMS text is one blob. If it uses numbered headings
// ("1. Title" / "01 · Title" on their own line) split on them so the Contents
// list works; otherwise show it as a single block.
function parseCms(text: string): Section[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const heading = /^\s*0?(\d{1,2})\s*[.)·:\-–]\s*(\S.{1,70})$/;
  const out: Section[] = [];
  let cur: Section | null = null;
  for (const line of lines) {
    const m = line.match(heading);
    if (m && !/[.!?]$/.test(m[2].trim())) {
      cur = { title: m[2].trim(), body: [] };
      out.push(cur);
    } else if (line.trim()) {
      if (!cur) {
        cur = { title: "", body: [] };
        out.push(cur);
      }
      cur.body.push(line.trim());
    }
  }
  return out.filter((s) => s.title || s.body.length);
}

/** Shared layout for the Terms of service and Privacy policy pages (screen 45). */
export default function LegalDoc({ kind }: { kind: LegalKind }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const router = useRouter();
  const [cms, setCms] = useState<{
    en: string | null;
    ur: string | null;
    updatedAt?: string;
  }>({ en: null, ur: null });
  const scrollRef = useRef<ScrollView>(null);
  const offsets = useRef<Record<number, number>>({});
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  useEffect(() => {
    miscApi
      .getPage(kind)
      .then((res) => {
        const p = res.data.page;
        if (p?.contentEn)
          setCms({
            en: p.contentEn,
            ur: p.contentUr || null,
            updatedAt: p.updatedAt,
          });
      })
      .catch(() => {});
  }, [kind]);

  const cmsText = (language === "ur" && cms.ur) || cms.en;
  const sections = useMemo<Section[]>(() => {
    if (!cmsText) return fallback[kind];
    const parsed = parseCms(cmsText);
    return parsed.length ? parsed : [{ title: "", body: [cmsText] }];
  }, [cmsText, kind]);
  const titled = sections.filter((s) => s.title).length >= 2;

  const updated = new Date(
    cms.updatedAt ?? FALLBACK_UPDATED,
  ).toLocaleDateString(language === "ur" ? "ur-PK" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const title =
    kind === "terms" ? t("legalTermsHeader") : t("legalPrivacyHeader");
  const num = (i: number) => String(i + 1).padStart(2, "0");

  const share = () =>
    Share.share({
      title,
      message:
        `${title}\n\n` +
        sections
          .map((s, i) => `${num(i)} · ${s.title}\n${s.body.join("\n")}`)
          .join("\n\n"),
    }).catch(() => {});

  const tabs: {
    key: LegalKind;
    label: string;
    route: "/legal/terms" | "/legal/privacy";
  }[] = [
    { key: "terms", label: t("legalTabTerms"), route: "/legal/terms" },
    { key: "privacy", label: t("legalTabPrivacy"), route: "/legal/privacy" },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <View
        style={{
          backgroundColor: d.surface,
          borderBottomWidth: 1,
          borderBottomColor: d.borderSoft,
        }}
      >
        <DetailHeader
          flat
          title={title}
          subtitle={t("legalUpdated").replace("{date}", updated)}
          onBack={() => router.back()}
          right={
            <Pressable
              onPress={share}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Share"
            >
              <Icon name="share-outline" size="medium" tone="primary" />
            </Pressable>
          }
        />
        <View style={[styles.tabs, { flexDirection: rowDir }]}>
          {tabs.map((tab) => {
            const on = tab.key === kind;
            return (
              <Pressable
                key={tab.key}
                onPress={() => !on && router.replace(tab.route)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[
                  styles.tab,
                  { borderBottomColor: on ? d.teal : "transparent" },
                  isRTL ? { marginLeft: 26 } : { marginRight: 26 },
                ]}
              >
                <Text
                  style={{
                    fontFamily: on ? F.sansSemi : F.sans,
                    ...textScale("h3"),
                    color: on ? d.teal : d.muted,
                  }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
        showsVerticalScrollIndicator={false}
      >
        {titled && (
          <Card style={{ overflow: "hidden", marginBottom: 22 }}>
            <View
              style={[
                styles.contentsHead,
                {
                  backgroundColor: d.dark ? d.canvasAlt : "#F7F8F9",
                  borderBottomColor: d.divider,
                },
              ]}
            >
              <Text style={[styles.mono, { color: d.muted, textAlign: align }]}>
                {t("legalContents").toUpperCase()}
              </Text>
            </View>
            {sections.map((s, i) => (
              <Pressable
                key={i}
                onPress={() =>
                  scrollRef.current?.scrollTo({
                    y: Math.max(0, (offsets.current[i] ?? 0) - 8),
                    animated: true,
                  })
                }
                accessibilityRole="button"
                style={[
                  styles.contentsRow,
                  { flexDirection: rowDir },
                  i > 0 && { borderTopWidth: 1, borderTopColor: d.divider },
                ]}
              >
                <Text style={[styles.contentsNum, { color: d.muted }]}>
                  {num(i)}
                </Text>
                <Text
                  style={[
                    styles.contentsTitle,
                    { color: d.ink, textAlign: align },
                    isRTL ? { marginRight: 16 } : { marginLeft: 16 },
                  ]}
                >
                  {s.title}
                </Text>
              </Pressable>
            ))}
          </Card>
        )}

        {sections.map((s, i) => (
          <View
            key={i}
            onLayout={(e) => {
              // y of the section inside the scroll content = its y + the contents card above it
              offsets.current[i] = e.nativeEvent.layout.y;
            }}
            style={{ marginBottom: 26 }}
          >
            {!!s.title && (
              <Text style={[styles.h, { color: d.ink, textAlign: align }]}>
                {titled ? `${num(i)} · ` : ""}
                {s.title}
              </Text>
            )}
            {s.body.map((para, j) => (
              <Text
                key={j}
                style={[styles.p, { color: d.text2, textAlign: align }]}
              >
                {para}
              </Text>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: 16 },
  tab: { paddingTop: 6, paddingBottom: 12, borderBottomWidth: 3 },
  contentsHead: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  mono: { ...textStyle("bodySmall", "medium", "mono") },
  contentsRow: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 17,
  },
  contentsNum: { ...textStyle("bodyLarge", "regular", "mono") },
  contentsTitle: { flex: 1, ...textStyle("bodyLarge", "semibold") },
  h: { ...textStyle("h2"), marginBottom: 10 },
  p: { ...textStyle("bodyLarge", "regular"), marginBottom: 14 },
});
