// import React, { useState } from "react";
// import {
//   View,
//   Text,
//   ScrollView,
//   Pressable,
//   Linking,
//   TextInput,
// } from "react-native";
// import { useRouter } from "expo-router";
// import { miscApi } from "../src/api/misc";
// import { apiError } from "../src/api/client";
// import { useAuth } from "../src/context/AuthContext";
// import { useLanguage } from "../src/context/LanguageContext";
// import { useAlert } from "../src/context/AlertContext";
// import { AuthHeader } from "../src/components/AuthKit";
// import { Card, SectionLabel, SmallButton } from "../src/components/DesignKit";
// import { useDesign } from "../src/theme/redesign";
// import { F } from "../src/theme/fonts";
// import { TranslationKey } from "../src/i18n/translations";
// import { textStyle, textScale, inputStyle } from "../src/theme/typography";
// import GradientTile from "../src/components/GradientTile";
// import Icon from "../src/components/Icon";

// const TOPICS: { key: string; label: TranslationKey }[] = [
//   { key: "request", label: "topicMyRequest" },
//   { key: "account", label: "topicAccount" },
//   { key: "partnership", label: "topicPartnership" },
//   { key: "report", label: "topicReportUser" },
// ];

// export default function Contact() {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const alert = useAlert();
//   const router = useRouter();
//   const { user } = useAuth();
//   const [name, setName] = useState(user?.name ?? "");
//   const [email, setEmail] = useState(user?.email ?? "");
//   const [topic, setTopic] = useState("request");
//   const [message, setMessage] = useState("");
//   const [sending, setSending] = useState(false);
//   const [reference, setReference] = useState<string | null>(null);
//   const align = isRTL ? "right" : "left";
//   const rowDir = isRTL ? "row-reverse" : "row";

//   const send = async () => {
//     if (!name.trim() || !email.trim() || !message.trim())
//       return alert(t("missingInfoTitle"), t("fillEveryField"));
//     setSending(true);
//     try {
//       const subject = t(TOPICS.find((x) => x.key === topic)!.label);
//       const res = await miscApi.sendContactMessage({
//         name: name.trim(),
//         email: email.trim(),
//         subject,
//         message: message.trim(),
//       });
//       setReference(res.data?.reference ?? null);
//       setMessage("");
//     } catch (err: any) {
//       alert(t("couldntSend"), apiError(err).message);
//     } finally {
//       setSending(false);
//     }
//   };

//   const box = {
//     height: 49,
//     borderRadius: 10,
//     borderWidth: 1,
//     borderColor: d.border,
//     backgroundColor: d.surface,
//     paddingHorizontal: 11,
//     justifyContent: "center" as const,
//   };
//   const inputText = {
//     ...textStyle("body"),
//     color: d.ink,
//     padding: 0,
//     textAlign: align,
//   } as const;

//   return (
//     <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//       <AuthHeader title={t("contactUsTitle")} onBack={() => router.back()} />
//       <ScrollView
//         contentContainerStyle={{
//           paddingHorizontal: 17,
//           paddingTop: 15,
//           paddingBottom: 100,
//         }}
//         showsVerticalScrollIndicator={false}
//         keyboardShouldPersistTaps="handled"
//       >
//         {reference && (
//           <View
//             style={{
//               flexDirection: rowDir,
//               alignItems: "center",
//               backgroundColor: d.okBg,
//               borderColor: d.okBorder,
//               borderWidth: 1,
//               borderRadius: 11,
//               paddingVertical: 13,
//               paddingHorizontal: 13,
//               marginBottom: 15,
//             }}
//           >
//             <Icon symbol="checkCircle" size="medium" color={d.okIcon} />
//             <View
//               style={[
//                 { flex: 1 },
//                 isRTL ? { marginRight: 11 } : { marginLeft: 11 },
//               ]}
//             >
//               <Text
//                 style={{
//                   ...textStyle("label", "semibold"),
//                   color: d.okText,
//                   textAlign: align,
//                 }}
//               >
//                 {t("contactMessageSent")}
//               </Text>
//               <Text
//                 style={{
//                   ...textStyle("bodySmall"),
//                   color: d.dark ? d.okText : "#3A6B54",
//                   textAlign: align,
//                 }}
//               >
//                 {t("contactReferenceLine").replace(
//                   "{ref}",
//                   reference.replace(/^SUP-/, ""),
//                 )}
//               </Text>
//             </View>
//           </View>
//         )}

//         <Card style={{ padding: 15 }}>
//           <SectionLabel>{t("contactNewMessage")}</SectionLabel>
//           <View style={{ flexDirection: rowDir, marginTop: 10 }}>
//             <View
//               style={[
//                 box,
//                 { flex: 1, [isRTL ? "marginLeft" : "marginRight"]: 9 },
//               ]}
//             >
//               <TextInput
//                 value={name}
//                 onChangeText={setName}
//                 placeholder={t("yourNameLabel")}
//                 placeholderTextColor={d.muted}
//                 style={inputText}
//               />
//             </View>
//             <View style={[box, { flex: 1 }]}>
//               <TextInput
//                 value={email}
//                 onChangeText={setEmail}
//                 autoCapitalize="none"
//                 keyboardType="email-address"
//                 placeholder="Email"
//                 placeholderTextColor={d.muted}
//                 style={inputText}
//               />
//             </View>
//           </View>

//           <Text
//             style={{
//               ...textStyle("label", "semibold"),
//               color: d.ink,
//               marginTop: 16,
//               marginBottom: 8,
//               textAlign: align,
//             }}
//           >
//             {t("contactWhatsItAbout")}
//           </Text>
//           <View style={{ flexDirection: rowDir, flexWrap: "wrap", gap: 7 }}>
//             {TOPICS.map((o) => {
//               const on = topic === o.key;
//               return (
//                 <Pressable
//                   key={o.key}
//                   onPress={() => setTopic(o.key)}
//                   accessibilityRole="radio"
//                   accessibilityState={{ selected: on }}
//                   style={{
//                     height: 31,
//                     borderRadius: 9,
//                     paddingHorizontal: 11,
//                     justifyContent: "center",
//                     backgroundColor: on
//                       ? d.dark
//                         ? d.ink
//                         : "#101418"
//                       : d.surface,
//                     borderWidth: on ? 0 : 1,
//                     borderColor: d.border,
//                   }}
//                 >
//                   <Text
//                     style={{
//                       fontFamily: on ? F.sansSemi : F.sansMed,
//                       ...textScale("bodySmall"),
//                       color: on ? (d.dark ? d.surface : "#FFFFFF") : d.ink,
//                     }}
//                   >
//                     {t(o.label)}
//                   </Text>
//                 </Pressable>
//               );
//             })}
//           </View>

//           <Text
//             style={{
//               ...textStyle("label", "semibold"),
//               color: d.ink,
//               marginTop: 16,
//               marginBottom: 6,
//               textAlign: align,
//             }}
//           >
//             {t("contactHowCanWeHelp")}
//           </Text>
//           <View
//             style={{
//               height: 127,
//               borderRadius: 11,
//               borderWidth: 1,
//               borderColor: d.border,
//               backgroundColor: d.surface,
//               padding: 11,
//             }}
//           >
//             <TextInput
//               value={message}
//               onChangeText={setMessage}
//               multiline
//               textAlignVertical="top"
//               placeholder={t("contactMessagePlaceholder")}
//               placeholderTextColor={d.muted}
//               style={{
//                 flex: 1,
//                 ...inputStyle("label", "regular"),
//                 lineHeight: 20,
//                 color: d.ink,
//                 padding: 0,
//                 textAlign: align,
//               }}
//             />
//           </View>

//           <View style={{ marginTop: 14 }}>
//             <SmallButton
//               label={t("contactSendMessage")}
//               variant="teal"
//               height={50}
//               disabled={sending}
//               style={{ borderRadius: 12 }}
//               onPress={send}
//             />
//           </View>
//         </Card>
//         <View
//           style={{
//             flexDirection: rowDir,
//             alignItems: "flex-start",
//             backgroundColor: d.redTint,
//             borderColor: d.dark ? d.red + "66" : "#F1CFCB",
//             borderWidth: 1,
//             borderRadius: 20,
//             paddingVertical: 13,
//             paddingHorizontal: 13,
//             marginTop: 15,
//           }}
//         >
//           <Icon symbol="emergency" size="small" color={d.red} />
//           <Text
//             style={{
//               flex: 1,
//               ...textStyle("label", "regular"),
//               color: d.dark ? d.red : "#8E2A21",
//               marginHorizontal: 10,
//               textAlign: align,
//             }}
//           >
//             {t("contactNotMonitored")}
//           </Text>
//         </View>

//         <Card style={{ padding: 15, marginTop: 15 }}>
//           <Pressable
//             onPress={() => Linking.openURL("mailto:support@blooddonation.pk")}
//             style={{ flexDirection: rowDir, alignItems: "center" }}
//             accessibilityRole="link"
//           >
//             <GradientTile kind="teal" size={34}>
//               <Icon symbol="mail" size="small" color="#FFFFFF" />
//             </GradientTile>
//             <Text
//               style={{
//                 ...textStyle("body", "medium"),
//                 color: d.ink,
//                 marginHorizontal: 11,
//               }}
//             >
//               support@blooddonation.pk
//             </Text>
//           </Pressable>
//           <View
//             style={{
//               flexDirection: rowDir,
//               alignItems: "center",
//               marginTop: 16,
//             }}
//           >
//             <GradientTile kind="indigo" size={34}>
//               <Icon symbol="schedule" size="small" color="#FFFFFF" />
//             </GradientTile>
//             <Text
//               style={{
//                 ...textStyle("body", "medium"),
//                 color: d.ink,
//                 marginHorizontal: 11,
//               }}
//             >
//               {t("contactHours")}
//             </Text>
//           </View>
//         </Card>

//         {/* Existing emergency helpline shortcut, kept below the design's blocks */}
//         <Pressable
//           onPress={() => Linking.openURL("tel:+923001122000")}
//           accessibilityRole="link"
//           style={{ marginTop: 15 }}
//         >
//           <Card
//             style={{ padding: 15, flexDirection: rowDir, alignItems: "center" }}
//           >
//             <Icon symbol="phone" size="small" tone="active" />
//             <View
//               style={[
//                 { flex: 1 },
//                 isRTL ? { marginRight: 11 } : { marginLeft: 11 },
//               ]}
//             >
//               <Text
//                 style={{
//                   ...textStyle("body", "semibold"),
//                   color: d.ink,
//                   textAlign: align,
//                 }}
//               >
//                 {t("callHelpline")}
//               </Text>
//               <Text
//                 style={{
//                   ...textStyle("label", "medium", "mono"),
//                   color: d.teal,
//                   textAlign: align,
//                 }}
//               >
//                 +92 300 1122 000
//               </Text>
//             </View>
//           </Card>
//         </Pressable>
//       </ScrollView>
//     </View>
//   );
// }

import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Linking,
  TextInput,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";

import { miscApi } from "../src/api/misc";
import { apiError } from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";

import { AuthHeader } from "../src/components/AuthKit";
import { Card, SmallButton } from "../src/components/DesignKit";
import { useDesign } from "../src/theme/redesign";
import { TranslationKey } from "../src/i18n/translations";
import { textStyle, inputStyle } from "../src/theme/typography";

import GradientTile from "../src/components/GradientTile";
import Icon from "../src/components/Icon";
import FadeUp from "../src/components/FadeUp";

/* -------------------------------------------------------
   CONTACT TOPICS
------------------------------------------------------- */

const TOPICS: {
  key: string;
  label: TranslationKey;
  icon: string;
}[] = [
  {
    key: "request",
    label: "topicMyRequest",
    icon: "document-text-outline",
  },
  {
    key: "account",
    label: "topicAccount",
    icon: "person-outline",
  },
  {
    key: "partnership",
    label: "topicPartnership",
    icon: "people-outline",
  },
  {
    key: "report",
    label: "topicReportUser",
    icon: "flag-outline",
  },
];

/* -------------------------------------------------------
   SECTION HEADING
------------------------------------------------------- */

function ContactSectionHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const d = useDesign();

  return (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionHeadingRow}>
        <View
          style={[styles.headingLine, { backgroundColor: d.teal || "#168C79" }]}
        />

        <Text style={[styles.headingStar, { color: d.teal || "#168C79" }]}>
          ✦
        </Text>

        <Text style={[styles.sectionHeadingText, { color: d.ink }]}>
          {title}
        </Text>

        <Text style={[styles.headingStar, { color: d.teal || "#168C79" }]}>
          ✦
        </Text>

        <View
          style={[styles.headingLine, { backgroundColor: d.teal || "#168C79" }]}
        />
      </View>

      {subtitle ? (
        <Text style={[styles.sectionHeadingSub, { color: d.muted }]}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------
   FORM LABEL
------------------------------------------------------- */

function FieldLabel({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) {
  const d = useDesign();

  return (
    <View style={styles.fieldLabelRow}>
      <Text style={[styles.fieldLabel, { color: d.ink }]}>{children}</Text>

      {required ? <Text style={styles.requiredMark}>*</Text> : null}
    </View>
  );
}

/* -------------------------------------------------------
   TOPIC CHIP
------------------------------------------------------- */

function TopicChip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon: string;
  selected: boolean;
  onPress: () => void;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();

  const activeColor = d.teal || "#168C79";

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.topicChip,
        {
          flexDirection: isRTL ? "row-reverse" : "row",
          backgroundColor: selected
            ? d.dark
              ? d.ink
              : activeColor
            : d.surface,
          borderColor: selected ? activeColor : d.border,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <Icon
        name={icon as any}
        size="small"
        color={selected ? "#FFFFFF" : d.muted}
      />

      <Text
        style={[
          styles.topicText,
          {
            color: selected ? "#FFFFFF" : d.ink,
          },
        ]}
      >
        {label}
      </Text>

      {selected ? (
        <Icon name="checkmark-circle" size="small" color="#FFFFFF" />
      ) : null}
    </Pressable>
  );
}

/* -------------------------------------------------------
   CONTACT SCREEN
------------------------------------------------------- */

export default function Contact() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { user } = useAuth();

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [topic, setTopic] = useState("request");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState<string | null>(null);

  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const activeColor = d.teal || "#168C79";

  /* -----------------------------------------------------
     SEND MESSAGE
  ----------------------------------------------------- */

  const send = async () => {
    if (!name.trim() || !email.trim() || !message.trim()) {
      return alert(t("missingInfoTitle"), t("fillEveryField"));
    }

    if (sending) return;

    setSending(true);

    try {
      const selectedTopic =
        TOPICS.find((item) => item.key === topic) ?? TOPICS[0];

      const subject = t(selectedTopic.label);

      const res = await miscApi.sendContactMessage({
        name: name.trim(),
        email: email.trim(),
        subject,
        message: message.trim(),
      });

      setReference(res.data?.reference ?? null);
      setMessage("");
    } catch (err: any) {
      alert(t("couldntSend"), apiError(err).message);
    } finally {
      setSending(false);
    }
  };

  /* -----------------------------------------------------
     INPUT STYLE
  ----------------------------------------------------- */

  const inputBox = {
    borderWidth: 1,
    borderColor: d.border,
    backgroundColor: d.surface,
    borderRadius: 14,
  };

  const inputText = {
    ...textStyle("body"),
    color: d.ink,
    padding: 0,
    textAlign: align,
  } as const;

  /* -----------------------------------------------------
     OPEN EXTERNAL LINKS
  ----------------------------------------------------- */

  const openEmail = () => {
    void Linking.openURL("mailto:support@blooddonation.pk").catch(() => {
      alert(t("couldntSend"), "Unable to open your email application.");
    });
  };

  const openHelpline = () => {
    void Linking.openURL("tel:+923001122000").catch(() => {
      alert(t("couldntSend"), "Unable to open the phone application.");
    });
  };

  /* -----------------------------------------------------
     RENDER
  ----------------------------------------------------- */

  return (
    <View style={[styles.screen, { backgroundColor: d.canvasAlt }]}>
      <AuthHeader title={t("contactUsTitle")} onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* INTRODUCTION HERO */}

        <FadeUp delay={0}>
          <Card
            style={[
              styles.heroCard,
              {
                borderColor: `${activeColor}35`,
              },
            ]}
          >
            <View
              style={[
                styles.heroTop,
                {
                  flexDirection: rowDir,
                },
              ]}
            >
              <GradientTile kind="teal" size={57}>
                <Icon name="chatbubbles-outline" size="large" color="#FFFFFF" />
              </GradientTile>

              <View
                style={[
                  styles.heroBadge,
                  {
                    backgroundColor: d.tealTint || "#E5F5F0",
                  },
                ]}
              >
                <View
                  style={[styles.onlineDot, { backgroundColor: activeColor }]}
                />

                <Text style={[styles.heroBadgeText, { color: activeColor }]}>
                  {t("contactUsTitle")}
                </Text>
              </View>
            </View>

            <Text
              style={[
                styles.heroTitle,
                {
                  color: d.ink,
                  textAlign: align,
                },
              ]}
            >
              {t("contactNewMessage")}
            </Text>

            <Text
              style={[
                styles.heroDescription,
                {
                  color: d.text2,
                  textAlign: align,
                },
              ]}
            >
              {t("contactHowCanWeHelp")}
            </Text>

            <View
              style={[
                styles.heroFooter,
                {
                  borderTopColor: d.divider,
                  flexDirection: rowDir,
                },
              ]}
            >
              <Icon name="heart-outline" size="small" color={activeColor} />

              <Text style={[styles.heroFooterText, { color: d.muted }]}>
                {t("appTagline")}
              </Text>
            </View>
          </Card>
        </FadeUp>

        {/* SUCCESS CONFIRMATION */}

        {reference ? (
          <FadeUp delay={40}>
            <View
              style={[
                styles.successCard,
                {
                  flexDirection: rowDir,
                  backgroundColor: d.okBg,
                  borderColor: d.okBorder,
                },
              ]}
            >
              <View
                style={[
                  styles.successIcon,
                  { backgroundColor: `${d.okIcon}18` },
                ]}
              >
                <Icon symbol="checkCircle" size="large" color={d.okIcon} />
              </View>

              <View style={styles.successContent}>
                <Text
                  style={[
                    styles.successTitle,
                    {
                      color: d.okText,
                      textAlign: align,
                    },
                  ]}
                >
                  {t("contactMessageSent")}
                </Text>

                <Text
                  style={[
                    styles.successDescription,
                    {
                      color: d.dark ? d.okText : "#3A6B54",
                      textAlign: align,
                    },
                  ]}
                >
                  {t("contactReferenceLine").replace(
                    "{ref}",
                    reference.replace(/^SUP-/, ""),
                  )}
                </Text>
              </View>
            </View>
          </FadeUp>
        ) : null}

        {/* CONTACT FORM */}

        <View style={styles.formSection}>
          <ContactSectionHeading title={t("contactNewMessage")} />

          <FadeUp delay={70}>
            <Card style={[styles.formCard, { borderColor: d.border }]}>
              {/* NAME AND EMAIL */}

              <View style={styles.fieldsGroup}>
                <FieldLabel required>{t("yourNameLabel")}</FieldLabel>

                <View
                  style={[
                    styles.inputContainer,
                    inputBox,
                    {
                      flexDirection: rowDir,
                    },
                  ]}
                >
                  <Icon name="person-outline" size="medium" color={d.muted} />

                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder={t("yourNameLabel")}
                    placeholderTextColor={d.muted}
                    style={[styles.textInput, inputText]}
                  />
                </View>
              </View>

              <View style={styles.fieldsGroup}>
                <FieldLabel required>Email</FieldLabel>

                <View
                  style={[
                    styles.inputContainer,
                    inputBox,
                    {
                      flexDirection: rowDir,
                    },
                  ]}
                >
                  <Icon symbol="mail" size="medium" color={d.muted} />

                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    autoCorrect={false}
                    placeholder="Email"
                    placeholderTextColor={d.muted}
                    style={[styles.textInput, inputText]}
                  />
                </View>
              </View>

              {/* TOPIC SELECTION */}

              <View style={styles.fieldsGroup}>
                <FieldLabel>{t("contactWhatsItAbout")}</FieldLabel>

                <View
                  style={[
                    styles.topicsGrid,
                    {
                      flexDirection: rowDir,
                    },
                  ]}
                >
                  {TOPICS.map((item) => (
                    <TopicChip
                      key={item.key}
                      label={t(item.label)}
                      icon={item.icon}
                      selected={topic === item.key}
                      onPress={() => setTopic(item.key)}
                    />
                  ))}
                </View>
              </View>

              {/* MESSAGE */}

              <View style={styles.fieldsGroup}>
                <FieldLabel required>{t("contactHowCanWeHelp")}</FieldLabel>

                <View style={[styles.messageContainer, inputBox]}>
                  <TextInput
                    value={message}
                    onChangeText={setMessage}
                    multiline
                    textAlignVertical="top"
                    placeholder={t("contactMessagePlaceholder")}
                    placeholderTextColor={d.muted}
                    style={[
                      styles.messageInput,
                      {
                        color: d.ink,
                        textAlign: align,
                      },
                    ]}
                  />

                  <View
                    style={[
                      styles.messageFooter,
                      {
                        borderTopColor: d.divider,
                        flexDirection: rowDir,
                      },
                    ]}
                  >
                    <Icon name="create-outline" size="small" color={d.muted} />

                    <Text
                      style={[styles.messageFooterText, { color: d.muted }]}
                    >
                      {message.length}
                    </Text>
                  </View>
                </View>
              </View>

              {/* SUBMIT */}

              <View style={styles.submitContainer}>
                <SmallButton
                  label={t("contactSendMessage")}
                  variant="teal"
                  height={53}
                  disabled={sending}
                  style={{
                    borderRadius: 15,
                  }}
                  onPress={send}
                />

                <View style={[styles.secureNote, { flexDirection: rowDir }]}>
                  <Icon symbol="lock" size="small" color={d.muted} />

                  <Text style={[styles.secureNoteText, { color: d.muted }]}>
                    {t("abPrivate")}
                  </Text>
                </View>
              </View>
            </Card>
          </FadeUp>
        </View>

        {/* IMPORTANT NOTICE */}

        <FadeUp delay={120}>
          <View
            style={[
              styles.noticeCard,
              {
                flexDirection: rowDir,
                backgroundColor: d.redTint,
                borderColor: d.dark ? d.red + "66" : "#F1CFCB",
              },
            ]}
          >
            <View
              style={[styles.noticeIcon, { backgroundColor: `${d.red}16` }]}
            >
              <Icon symbol="emergency" size="medium" color={d.red} />
            </View>

            <Text
              style={[
                styles.noticeText,
                {
                  color: d.dark ? d.red : "#8E2A21",
                  textAlign: align,
                },
              ]}
            >
              {t("contactNotMonitored")}
            </Text>
          </View>
        </FadeUp>

        {/* OTHER CONTACT OPTIONS */}

        <View style={styles.contactOptionsSection}>
          <ContactSectionHeading title={t("contactUsTitle")} />

          {/* SUPPORT EMAIL */}

          <FadeUp delay={150}>
            <Pressable
              onPress={openEmail}
              accessibilityRole="link"
              accessibilityLabel="support@blooddonation.pk"
            >
              {({ pressed }) => (
                <Card
                  style={[
                    styles.contactOptionCard,
                    pressed && styles.pressedCard,
                  ]}
                >
                  <View
                    style={[
                      styles.contactOptionContent,
                      { flexDirection: rowDir },
                    ]}
                  >
                    <GradientTile kind="teal" size={49}>
                      <Icon symbol="mail" size="medium" color="#FFFFFF" />
                    </GradientTile>

                    <View style={styles.contactOptionText}>
                      <Text
                        style={[
                          styles.optionTitle,
                          {
                            color: d.ink,
                            textAlign: align,
                          },
                        ]}
                      >
                        Email Support
                      </Text>

                      <Text
                        style={[
                          styles.optionValue,
                          {
                            color: d.text2,
                            textAlign: align,
                          },
                        ]}
                      >
                        support@blooddonation.pk
                      </Text>
                    </View>

                    <View
                      style={
                        isRTL ? { transform: [{ scaleX: -1 }] } : undefined
                      }
                    >
                      <Icon
                        symbol="chevronRight"
                        size="medium"
                        tone="secondary"
                      />
                    </View>
                  </View>
                </Card>
              )}
            </Pressable>
          </FadeUp>

          {/* SUPPORT HOURS */}

          <FadeUp delay={210}>
            <Card style={[styles.contactOptionCard, styles.hoursCard]}>
              <View
                style={[styles.contactOptionContent, { flexDirection: rowDir }]}
              >
                <GradientTile kind="indigo" size={49}>
                  <Icon symbol="schedule" size="medium" color="#FFFFFF" />
                </GradientTile>

                <View style={styles.contactOptionText}>
                  <Text
                    style={[
                      styles.optionTitle,
                      {
                        color: d.ink,
                        textAlign: align,
                      },
                    ]}
                  >
                    {t("contactHours")}
                  </Text>

                  <Text
                    style={[
                      styles.optionValue,
                      {
                        color: d.text2,
                        textAlign: align,
                      },
                    ]}
                  >
                    {t("contactHours")}
                  </Text>
                </View>
              </View>
            </Card>
          </FadeUp>
        </View>

        {/* EMERGENCY HELPLINE */}

        <View style={styles.emergencySection}>
          <ContactSectionHeading title={t("callHelpline")} />

          <FadeUp delay={260}>
            <Pressable
              onPress={openHelpline}
              accessibilityRole="link"
              accessibilityLabel={t("callHelpline")}
            >
              {({ pressed }) => (
                <Card
                  style={[
                    styles.emergencyCard,
                    {
                      borderColor: `${d.red}55`,
                    },
                    pressed && styles.pressedCard,
                  ]}
                >
                  <View
                    style={[styles.emergencyTop, { flexDirection: rowDir }]}
                  >
                    <GradientTile kind="red" size={53}>
                      <Icon symbol="phone" size="large" color="#FFFFFF" />
                    </GradientTile>

                    <View style={styles.emergencyBadge}>
                      <View
                        style={[styles.onlineDot, { backgroundColor: d.red }]}
                      />

                      <Text
                        style={[styles.emergencyBadgeText, { color: d.red }]}
                      >
                        {t("callHelpline")}
                      </Text>
                    </View>
                  </View>

                  <Text
                    style={[
                      styles.emergencyTitle,
                      {
                        color: d.ink,
                        textAlign: align,
                      },
                    ]}
                  >
                    {t("callHelpline")}
                  </Text>

                  <View
                    style={[styles.phoneNumberRow, { flexDirection: rowDir }]}
                  >
                    <Text
                      style={[
                        styles.phoneNumber,
                        {
                          color: d.red,
                          textAlign: align,
                        },
                      ]}
                    >
                      +92 300 1122 000
                    </Text>

                    <Icon name="call-outline" size="medium" color={d.red} />
                  </View>
                </Card>
              )}
            </Pressable>
          </FadeUp>
        </View>

        {/* FOOTER */}

        <View style={[styles.footer, { borderTopColor: d.divider }]}>
          <Icon symbol="heart" size="small" color={activeColor} />

          <Text style={[styles.footerText, { color: d.muted }]}>
            {t("appTagline")}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/* -------------------------------------------------------
   STYLES
------------------------------------------------------- */

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 100,
  },

  /* HERO */

  heroCard: {
    padding: 18,
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
  },

  heroTop: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 17,
  },

  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 30,
  },

  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    marginRight: 7,
  },

  heroBadgeText: {
    ...textStyle("label", "semibold"),
    fontSize: 10,
  },

  heroTitle: {
    ...textStyle("h2", "bold"),
    fontSize: 22,
    lineHeight: 31,
  },

  heroDescription: {
    ...textStyle("bodyLarge"),
    lineHeight: 24,
    marginTop: 9,
  },

  heroFooter: {
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    marginTop: 17,
    paddingTop: 13,
  },

  heroFooterText: {
    ...textStyle("label", "medium"),
    fontSize: 10,
    letterSpacing: 0.5,
  },

  /* SECTION HEADINGS */

  sectionHeading: {
    alignItems: "center",
    marginBottom: 16,
  },

  sectionHeadingRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  headingLine: {
    flex: 1,
    maxWidth: 55,
    height: 1.5,
    borderRadius: 5,
    opacity: 0.45,
  },

  headingStar: {
    fontSize: 11,
    fontWeight: "700",
  },

  sectionHeadingText: {
    ...textStyle("h3", "bold"),
    fontSize: 15,
    textAlign: "center",
  },

  sectionHeadingSub: {
    ...textStyle("bodySmall"),
    textAlign: "center",
    marginTop: 6,
  },

  /* SUCCESS */

  successCard: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 19,
    padding: 15,
    marginTop: 14,
  },

  successIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  successContent: {
    flex: 1,
    marginHorizontal: 11,
  },

  successTitle: {
    ...textStyle("body", "semibold"),
    fontSize: 14,
  },

  successDescription: {
    ...textStyle("bodySmall"),
    fontSize: 12,
    lineHeight: 19,
    marginTop: 4,
  },

  /* FORM */

  formSection: {
    marginTop: 27,
  },

  formCard: {
    padding: 16,
    borderRadius: 23,
    borderWidth: 1,
  },

  fieldsGroup: {
    marginBottom: 19,
  },

  fieldLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 9,
  },

  fieldLabel: {
    ...textStyle("label", "semibold"),
    fontSize: 13,
  },

  requiredMark: {
    color: "#E34F68",
    fontSize: 15,
    marginLeft: 4,
  },

  inputContainer: {
    minHeight: 53,
    alignItems: "center",
    paddingHorizontal: 13,
    gap: 11,
  },

  textInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
  },

  /* TOPIC CHIPS */

  topicsGrid: {
    flexWrap: "wrap",
    gap: 9,
  },

  topicChip: {
    minHeight: 41,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    gap: 7,
    alignItems: "center",
    justifyContent: "center",
  },

  topicText: {
    ...textStyle("label", "medium"),
    fontSize: 11,
  },

  /* MESSAGE */

  messageContainer: {
    minHeight: 155,
    paddingHorizontal: 13,
    paddingTop: 12,
    paddingBottom: 9,
  },

  messageInput: {
    flex: 1,
    minHeight: 100,
    ...inputStyle("body", "regular"),
    lineHeight: 22,
    padding: 0,
    textAlignVertical: "top",
  },

  messageFooter: {
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 7,
    borderTopWidth: 1,
    paddingTop: 8,
    marginTop: 7,
  },

  messageFooterText: {
    ...textStyle("label", "medium", "mono"),
    fontSize: 10,
  },

  /* SUBMIT */

  submitContainer: {
    marginTop: 1,
  },

  secureNote: {
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
  },

  secureNoteText: {
    ...textStyle("label"),
    fontSize: 10,
  },

  /* NOTICE */

  noticeCard: {
    alignItems: "flex-start",
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 15,
    marginTop: 17,
  },

  noticeIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  noticeText: {
    flex: 1,
    ...textStyle("bodySmall", "medium"),
    lineHeight: 20,
    marginHorizontal: 11,
  },

  /* CONTACT OPTIONS */

  contactOptionsSection: {
    marginTop: 29,
  },

  contactOptionCard: {
    padding: 15,
    borderRadius: 20,
    marginBottom: 11,
  },

  contactOptionContent: {
    alignItems: "center",
    gap: 12,
  },

  contactOptionText: {
    flex: 1,
  },

  optionTitle: {
    ...textStyle("body", "semibold"),
    fontSize: 14,
  },

  optionValue: {
    ...textStyle("bodySmall"),
    fontSize: 12,
    marginTop: 4,
  },

  hoursCard: {
    marginBottom: 0,
  },

  /* EMERGENCY */

  emergencySection: {
    marginTop: 29,
  },

  emergencyCard: {
    padding: 17,
    borderRadius: 22,
    borderWidth: 1,
  },

  emergencyTop: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 15,
  },

  emergencyBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 30,
    backgroundColor: "#FCEBED",
  },

  emergencyBadgeText: {
    ...textStyle("label", "semibold"),
    fontSize: 10,
  },

  emergencyTitle: {
    ...textStyle("h4", "semibold"),
    fontSize: 14,
  },

  phoneNumberRow: {
    alignItems: "center",
    gap: 9,
    marginTop: 9,
  },

  phoneNumber: {
    ...textStyle("h3", "bold", "mono"),
    fontSize: 17,
  },

  pressedCard: {
    transform: [{ scale: 0.985 }],
    opacity: 0.9,
  },

  /* FOOTER */

  footer: {
    borderTopWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 19,
    marginTop: 28,
    gap: 7,
  },

  footerText: {
    ...textStyle("label", "medium"),
    fontSize: 10,
    textAlign: "center",
  },
});
