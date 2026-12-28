import React, { useCallback, useEffect, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { apiClient } from "../src/api/client";
import AppText from "../src/components/AppText";
import { DetailHeader, LargeButton } from "../src/components/DesignKit";
import HelpChat from "../src/components/HelpChat";
import Icon from "../src/components/Icon";
import { SettingsCard, SettingsRow, SettingsSection, settingsPage } from "../src/components/SettingsKit";
import SupportCallSheet from "../src/components/SupportCallSheet";
import SupportCard from "../src/components/SupportCard";
import { useHelpChat } from "../src/hooks/useHelpChat";
import { useSupportAvailability } from "../src/hooks/useSupportAvailability";
import { useChatText } from "../src/i18n/chatTranslations";
import { useDesign } from "../src/theme/redesign";
import { inputStyle } from "../src/theme/typography";

const TOPICS = [
  { title: "hcDonating", items: ["1", "2", "3"] },
  { title: "hcEmergencies", items: ["4", "5"] },
  { title: "hcAccount", items: ["6", "7"] },
];

// Help Center: the support team, how requests work, and the common questions. Help Chat and the
// support call open on top of it, so there is one place that knows whether an agent is free.
export default function HelpCenter() {
  const d = useDesign();
  const { t, isRTL } = useChatText();
  const router = useRouter();
  const row = isRTL ? "row-reverse" : "row";
  // A notification about a support reply opens the chat itself
  const { chat: wanted } = useLocalSearchParams<{ chat?: string }>();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>("1");
  const [chatOpen, setChatOpen] = useState(wanted === "1");
  const [callOpen, setCallOpen] = useState(false);
  const [support, setSupport] = useState({ chat: true, hours: "" });
  // Whether an agent is free, live from the server; it decides again when the call is placed.
  const { state: availability, check: checkSupport } = useSupportAvailability();
  const inChat = chatOpen && support.chat;
  const chat = useHelpChat(inChat);

  useEffect(() => {
    let alive = true;
    apiClient
      .get("/app-config")
      .then((res) => {
        const c = res.data?.config;
        if (alive && c) setSupport({ chat: c.supportChatEnabled !== false, hours: c.supportHours || "" });
      })
      .catch(() => {
        // Keep Help Chat if the settings can't be loaded; the server still enforces them.
      });
    return () => {
      alive = false;
    };
  }, []);

  // Android's Back closes the chat, not Help Center behind it
  useFocusEffect(
    useCallback(() => {
      if (!inChat) return;
      const back = BackHandler.addEventListener("hardwareBackPress", () => {
        setChatOpen(false);
        return true;
      });
      return () => back.remove();
    }, [inChat]),
  );

  const q = query.trim().toLowerCase();
  const topics = TOPICS.map((topic) => ({
    ...topic,
    items: topic.items
      .map((id) => ({ id, question: t(`hcQ${id}`), answer: t(`hcA${id}`) }))
      .filter((i) => !q || i.question.toLowerCase().includes(q) || i.answer.toLowerCase().includes(q)),
  })).filter((topic) => topic.items.length > 0);

  const openCall = () => setCallOpen(true);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      {inChat ? (
        <HelpChat chat={chat} onBack={() => setChatOpen(false)} onCall={availability === "available" ? openCall : null} />
      ) : (
        <>
          <DetailHeader flat title={t("hcTitle")} onBack={() => router.back()} />
          <View style={[styles.search, { flexDirection: row, backgroundColor: d.surface, borderColor: d.border }]}>
            <Icon symbol="search" size={21} color={d.teal} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("hcSearch")}
              placeholderTextColor={d.muted}
              returnKeyType="search"
              accessibilityLabel={t("hcSearch")}
              style={[styles.input, { color: d.ink, textAlign: isRTL ? "right" : "left" }]}
            />
            {query ? (
              <Pressable onPress={() => setQuery("")} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("chatSearchClear")}>
                <Icon name="close-circle" size="medium" color={d.muted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView contentContainerStyle={settingsPage} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {!q ? (
              <View style={{ gap: 14, paddingTop: 10 }}>
                {support.chat || availability !== "disabled" ? (
                  <SupportCard state={availability} chat={support.chat} hours={support.hours} onChat={() => setChatOpen(true)} onCall={openCall} onCheck={checkSupport} />
                ) : null}
                <SettingsCard>
                  <SettingsRow testID="hc-lc-guide" icon="book-outline" label={t("lc2GuideTitle")} hint={t("lc2GuideHelpLine")} onPress={() => router.push("/lifecycle/guide" as any)} last />
                </SettingsCard>
              </View>
            ) : null}

            {topics.map((topic) => (
              <SettingsSection key={topic.title} title={t(topic.title)}>
                {topic.items.map((item, i) => (
                  <Question key={item.id} question={item.question} answer={item.answer} open={open === item.id} last={i === topic.items.length - 1}
                    onPress={() => setOpen(open === item.id ? null : item.id)} />
                ))}
              </SettingsSection>
            ))}

            {!topics.length ? (
              <View testID="hc-no-results" style={styles.empty}>
                <Icon name="search-outline" size={40} color={d.muted} />
                <AppText variant="h4" style={{ color: d.ink, textAlign: "center" }}>{t("hcNoResults")}</AppText>
                <LargeButton label={t("chatSearchClear")} variant="outline" onPress={() => setQuery("")} style={{ alignSelf: "stretch", marginTop: 8 }} />
              </View>
            ) : null}
            <BottomInset />
          </ScrollView>
        </>
      )}

      <SupportCallSheet
        visible={callOpen}
        state={availability}
        hours={support.hours}
        onClose={() => setCallOpen(false)}
        onChatInstead={support.chat ? () => setChatOpen(true) : undefined}
      />
    </View>
  );
}

function Question({ question, answer, open, last, onPress }: { question: string; answer: string; open: boolean; last: boolean; onPress: () => void }) {
  const d = useDesign();
  const { isRTL } = useChatText();
  const align = isRTL ? "right" : "left";
  return (
    <View style={{ borderBottomWidth: last ? 0 : 1, borderBottomColor: d.divider }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.question, { flexDirection: isRTL ? "row-reverse" : "row", backgroundColor: pressed ? d.canvasAlt : "transparent" }]}>
        <AppText variant="button" style={{ flex: 1, color: open ? d.teal : d.ink, textAlign: align }}>{question}</AppText>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={18} color={open ? d.teal : d.muted} />
      </Pressable>
      {open ? <AppText variant="body" style={[styles.answer, { color: d.text2, textAlign: align }]}>{answer}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { alignItems: "center", gap: 10, marginHorizontal: 16, marginBottom: 4, minHeight: 52, borderRadius: 26, borderWidth: 1, paddingHorizontal: 17 },
  input: { ...inputStyle("bodyLarge"), flex: 1, minWidth: 0, height: 50, padding: 0 },
  question: { alignItems: "center", gap: 12, minHeight: 57, paddingVertical: 12, paddingHorizontal: 16 },
  answer: { paddingHorizontal: 16, paddingBottom: 16, marginTop: -2 },
  empty: { alignItems: "center", gap: 10, paddingTop: 60, paddingHorizontal: 16 },
});
