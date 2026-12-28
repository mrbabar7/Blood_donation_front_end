import React, { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { apiError } from "../src/api/client";
import { miscApi } from "../src/api/misc";
import AppText from "../src/components/AppText";
import { Card, DetailHeader, FormField, LargeButton } from "../src/components/DesignKit";
import Icon from "../src/components/Icon";
import KeyboardFormView from "../src/components/KeyboardFormView";
import { SettingsCard, SettingsHeading, SettingsNote, SettingsRow, settingsPage } from "../src/components/SettingsKit";
import TextBox from "../src/components/TextBox";
import { useAlert } from "../src/context/AlertContext";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useDesign } from "../src/theme/redesign";
import { CONTACT_TOPICS, contactDetails, contactProblems, type ContactProblems } from "../src/utils/contactForm";

export default function Contact() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { user, token } = useAuth();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";

  const [details, setDetails] = useState(() => contactDetails(null));
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [topic, setTopic] = useState(CONTACT_TOPICS[0]);
  const [message, setMessage] = useState("");
  const [problems, setProblems] = useState<ContactProblems>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ reference: string } | null>(null);

  // If the settings can't be loaded, only the form is shown
  useEffect(() => {
    let alive = true;
    miscApi.getAppConfig().then((res) => alive && setDetails(contactDetails(res.data.config))).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const send = async () => {
    const wrong = contactProblems({ name, email, message });
    setProblems(wrong);
    if (sending || Object.keys(wrong).length) return;
    setSending(true);
    try {
      const res = await miscApi.sendContactMessage({ name: name.trim(), email: email.trim(), subject: t(topic.label), message: message.trim() });
      setSent({ reference: String(res.data?.reference ?? "") });
      setMessage("");
    } catch (err) {
      alert(t("couldntSend"), apiError(err).message);
    } finally {
      setSending(false);
    }
  };

  const openEmail = () => Linking.openURL(`mailto:${details.email}`).catch(() => alert(t("ctEmailAppFailed"), details.email));

  // Help Chat needs an account
  const chat = !!token && details.chat;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("contactUsTitle")} onBack={() => router.back()} />
      <KeyboardFormView style={{ backgroundColor: d.canvas }} contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
        {chat || details.email ? (
          <View style={{ marginBottom: 24 }}>
            <SettingsCard>
              {chat ? <SettingsRow testID="contact-chat" icon="chatbubble-ellipses-outline" label={t("ctHelpChat")} hint={t("ctHelpChatHint")} onPress={() => router.push({ pathname: "/help-center", params: { chat: "1" } })} last={!details.email} /> : null}
              {details.email ? <SettingsRow testID="contact-email" symbol="mail" label={t("ctEmail")} hint={details.email} onPress={openEmail} last /> : null}
            </SettingsCard>
          </View>
        ) : null}

        {sent ? (
          <Card style={styles.sent}>
            <View testID="contact-sent" accessibilityLiveRegion="polite" style={{ alignItems: "center" }}>
              <View style={[styles.sentTile, { backgroundColor: d.tealTint }]}>
                <Icon symbol="taskAlt" size={30} color={d.teal} />
              </View>
              <AppText variant="h3" style={{ color: d.ink, textAlign: "center", marginTop: 12 }}>{t("contactMessageSent")}</AppText>
              {sent.reference ? <AppText variant="body" style={{ color: d.text2, textAlign: "center", marginTop: 4 }}>{t("contactReferenceLine").replace("{ref}", sent.reference)}</AppText> : null}
            </View>
            <LargeButton label={t("ctSendAnother")} variant="outline" onPress={() => setSent(null)} style={{ marginTop: 18 }} />
          </Card>
        ) : (
          <>
            <SettingsHeading>{t("ctSendTitle")}</SettingsHeading>
            <Card style={styles.form}>
              <View>
                <AppText variant="label" weight="semibold" style={{ color: d.ink, textAlign: align, marginBottom: 8 }}>{t("contactWhatsItAbout")}</AppText>
                <View accessibilityRole="radiogroup" accessibilityLabel={t("contactWhatsItAbout")} style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
                  {CONTACT_TOPICS.map((item) => {
                    const on = item.key === topic.key;
                    return (
                      <Pressable key={item.key} testID={`topic-${item.key}`} onPress={() => setTopic(item)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                        style={({ pressed }) => [styles.chip, { backgroundColor: on ? d.tealTint : d.surface, borderColor: on ? d.teal : d.border, opacity: pressed ? 0.8 : 1 }]}>
                        <AppText variant="label" weight="semibold" style={{ color: on ? d.teal : d.ink }}>{t(item.label)}</AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <FormField label={t("yourNameLabel")} value={name} onChangeText={setName} autoComplete="name" editable={!sending} error={problems.name && t(problems.name)} />
              <FormField label={t("emailAddress")} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" editable={!sending} error={problems.email && t(problems.email)} />
              <TextBox testID="contact-message" label={t("ctMessage")} value={message} onChangeText={setMessage} placeholder={t("contactMessagePlaceholder")} disabled={sending} error={problems.message && t(problems.message)} />
              <LargeButton label={t("contactSendMessage")} loading={sending} onPress={send} />
            </Card>
          </>
        )}

        <SettingsNote symbol="warning" tone="warn" style={{ marginTop: 16 }}>{t("contactNotMonitored")}</SettingsNote>
        {details.hours ? <AppText testID="contact-hours" variant="label" weight="regular" style={{ color: d.muted, textAlign: "center", marginTop: 16 }}>{details.hours}</AppText> : null}
      </KeyboardFormView>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { padding: 16, borderRadius: 20, gap: 16 },
  chip: { minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, justifyContent: "center" },
  sent: { padding: 20, borderRadius: 20 },
  sentTile: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
});
