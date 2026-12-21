import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { useRouter } from "expo-router";
import { supportApi, SupportMessage } from "../src/api/support";
import { apiClient, apiError } from "../src/api/client";
import SupportCallSheet from "../src/components/SupportCallSheet";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { DetailHeader, LargeButton } from "../src/components/DesignKit";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDesign } from "../src/theme/redesign";
import { textStyle, inputStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";
import GradientTile from "../src/components/GradientTile";
import FadeUp from "../src/components/FadeUp";
import { fetchRequestEngine } from "../src/api/requests";

type FAQItem = {
  q: string;
  a: string;
};

type FAQGroup = {
  label: string;
  icon: string;
  color: string;
  items: FAQItem[];
};

function HelpSectionHeading({
  title,
  color,
}: {
  title: string;
  color: string;
}) {
  return (
    <View style={styles.sectionHeading}>
      <View style={styles.headingRow}>
        <View style={[styles.headingLine, { backgroundColor: color }]} />
        <View style={[styles.headingDiamond, { borderColor: color }]} />
        <Text style={[styles.sectionTitle, { color }]}>{title}</Text>
        <View style={[styles.headingDiamond, { borderColor: color }]} />
        <View style={[styles.headingLine, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

function FAQAccordion({
  item,
  index,
  isOpen,
  onPress,
  d,
  isRTL,
}: {
  item: FAQItem;
  index: number;
  isOpen: boolean;
  onPress: () => void;
  d: ReturnType<typeof useDesign>;
  isRTL: boolean;
}) {
  const progress = useRef(new Animated.Value(isOpen ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: isOpen ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [isOpen, progress]);

  const answerHeight = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 170],
  });

  const answerOpacity = progress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0.3, 1],
  });

  const rotation = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });

  return (
    <View
      style={[
        styles.faqItem,
        {
          borderColor: isOpen ? d.teal : d.border,
          backgroundColor: d.surface,
        },
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        style={[
          styles.questionRow,
          { flexDirection: isRTL ? "row-reverse" : "row" },
        ]}
      >
        <View
          style={[
            styles.questionNumber,
            {
              backgroundColor: isOpen ? d.teal : d.surface,
            },
          ]}
        >
          <Text
            style={[
              styles.questionNumberText,
              {
                color: isOpen ? "#FFFFFF" : d.teal,
              },
            ]}
          >
            {String(index + 1).padStart(2, "0")}
          </Text>
        </View>

        <Text
          style={[
            styles.questionText,
            {
              color: d.ink,
              textAlign: isRTL ? "right" : "left",
            },
          ]}
        >
          {item.q}
        </Text>

        <Animated.View
          style={[
            styles.expandIcon,
            {
              backgroundColor: isOpen ? d.teal : d.canvasAlt,
              transform: [{ rotate: rotation }],
            },
          ]}
        >
          <Icon
            symbol="expandMore"
            size="medium"
            color={isOpen ? "#FFFFFF" : d.muted}
          />
        </Animated.View>
      </Pressable>

      <Animated.View
        pointerEvents={isOpen ? "auto" : "none"}
        style={{
          height: answerHeight,
          opacity: answerOpacity,
          overflow: "hidden",
        }}
      >
        <View
          style={[
            styles.answerInner,
            {
              borderTopColor: d.divider,
              alignItems: isRTL ? "flex-end" : "flex-start",
            },
          ]}
        >
          <View style={[styles.answerAccent, { backgroundColor: d.teal }]} />

          <Text
            style={[
              styles.answerText,
              {
                color: d.text2,
                textAlign: isRTL ? "right" : "left",
              },
            ]}
          >
            {item.a}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

export default function HelpCenter() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  // "How requests work" (board 23) is listed only while the server serves the
  // new request engine.
  const [lcGuide, setLcGuide] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchRequestEngine().then((e) => alive && setLcGuide(e === "v2"));
    return () => {
      alive = false;
    };
  }, []);
  const insets = useSafeAreaInsets();

  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const groups: FAQGroup[] = [
    {
      label: t("hcDonating"),
      icon: "water-outline",
      color: "#D94E62",
      items: [
        { q: t("hcQ1"), a: t("hcA1") },
        { q: t("hcQ2"), a: t("hcA2") },
        { q: t("hcQ3"), a: t("hcA3") },
      ],
    },
    {
      label: t("hcEmergencies"),
      icon: "alert-circle-outline",
      color: "#E29B43",
      items: [
        { q: t("hcQ4"), a: t("hcA4") },
        { q: t("hcQ5"), a: t("hcA5") },
      ],
    },
    {
      label: t("hcAccount"),
      icon: "person-circle-outline",
      color: "#6576D9",
      items: [
        { q: t("hcQ6"), a: t("hcA6") },
        { q: t("hcQ7"), a: t("hcA7") },
      ],
    },
  ];

  const [query, setQuery] = useState("");

  // Server-controlled support availability.
  const [callOpen, setCallOpen] = useState(false);
  const [support, setSupport] = useState({
    chat: true,
    calls: true,
    hours: "",
  });

  useEffect(() => {
    let alive = true;

    apiClient
      .get("/app-config")
      .then((res) => {
        const c = res.data?.config;

        if (alive && c) {
          setSupport({
            chat: c.supportChatEnabled !== false,
            calls: c.supportCallsEnabled !== false,
            hours: c.supportHours || "",
          });
        }
      })
      .catch(() => {
        // Keep both options available if configuration cannot be loaded.
        // The server still enforces its own support availability rules.
      });

    return () => {
      alive = false;
    };
  }, []);

  const [open, setOpen] = useState<string | null>(groups[0].items[0].q);

  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const listRef = useRef<FlatList>(null);

  const q = query.trim().toLowerCase();

  const shown = groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !q ||
          item.q.toLowerCase().includes(q) ||
          item.a.toLowerCase().includes(q),
      ),
    }))
    .filter((group) => group.items.length > 0);

  /* -----------------------------------------------------
     SUPPORT CHAT
  ----------------------------------------------------- */

  const openChat = async () => {
    setChatOpen(true);

    try {
      const res = await supportApi.getMyThread();
      setMessages(res.data.messages);
    } catch {
      // No conversation yet — the first message creates one.
      setMessages([]);
    }
  };

  const send = async () => {
    if (!text.trim() || sending) return;

    setSending(true);

    const draft = text.trim();
    setText("");

    try {
      const res = await supportApi.sendMessage(draft);

      setMessages((prev) => [...prev, res.data.message]);

      requestAnimationFrame(() => {
        listRef.current?.scrollToEnd({
          animated: true,
        });
      });
    } catch (err: any) {
      setText(draft);
      alert(t("messageNotSent"), apiError(err).message);
    } finally {
      setSending(false);
    }
  };

  /* -----------------------------------------------------
     SUPPORT CHAT SCREEN
  ----------------------------------------------------- */

  if (chatOpen) {
    return (
      <View style={[styles.screen, { backgroundColor: d.canvasAlt }]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={0}
        >
          <DetailHeader
            title={t("chatWithSupport")}
            onBack={() => setChatOpen(false)}
          />

          <View
            style={[
              styles.chatHeaderInfo,
              {
                backgroundColor: d.surface,
                borderBottomColor: d.border,
                flexDirection: rowDir,
              },
            ]}
          >
            <GradientTile kind="teal" size={39}>
              <Icon name="headset-outline" size="medium" color="#FFFFFF" />
            </GradientTile>

            <View style={styles.chatHeaderText}>
              <Text style={[styles.chatHeaderTitle, { color: d.ink }]}>
                {t("chatWithSupport")}
              </Text>

              <Text style={[styles.chatHeaderSub, { color: d.muted }]}>
                {t("sendMsgSupportReply")}
              </Text>
            </View>
          </View>

          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m._id}
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingTop: 18,
              paddingBottom: 15,
              flexGrow: 1,
            }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={
              Platform.OS === "ios" ? "interactive" : "on-drag"
            }
            ListEmptyComponent={
              <View style={styles.emptyChat}>
                <GradientTile kind="teal" size={60}>
                  <Icon
                    name="chatbubbles-outline"
                    size="large"
                    color="#FFFFFF"
                  />
                </GradientTile>

                <Text style={[styles.emptyChatTitle, { color: d.ink }]}>
                  {t("chatWithSupport")}
                </Text>

                <Text style={[styles.emptyChatText, { color: d.muted }]}>
                  {t("sendMsgSupportReply")}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const mine = item.senderType === "user";

              return (
                <View
                  style={[
                    styles.messageRow,
                    {
                      justifyContent: mine ? "flex-end" : "flex-start",
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      mine
                        ? {
                            backgroundColor: d.buttonBottom,
                            borderBottomRightRadius: isRTL ? 17 : 5,
                            borderBottomLeftRadius: isRTL ? 5 : 17,
                          }
                        : {
                            backgroundColor: d.surface,
                            borderWidth: 1,
                            borderColor: d.border,
                            borderBottomLeftRadius: isRTL ? 5 : 17,
                            borderBottomRightRadius: isRTL ? 17 : 5,
                          },
                    ]}
                  >
                    <Text
                      style={[
                        styles.messageText,
                        {
                          color: mine ? "#FFFFFF" : d.ink,
                        },
                      ]}
                    >
                      {item.text}
                    </Text>
                  </View>
                </View>
              );
            }}
            onContentSizeChange={() =>
              listRef.current?.scrollToEnd({
                animated: false,
              })
            }
          />

          <View
            style={[
              styles.inputRow,
              {
                borderTopColor: d.border,
                backgroundColor: d.surface,
                flexDirection: rowDir,
                paddingBottom:
                  Platform.OS === "ios" ? Math.max(insets.bottom, 8) : 10,
              },
            ]}
          >
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t("describeYourIssue")}
              placeholderTextColor={d.muted}
              style={[
                styles.chatInput,
                {
                  backgroundColor: d.canvasAlt,
                  color: d.ink,
                  textAlign: align,
                },
              ]}
              multiline={false}
              returnKeyType="send"
              onSubmitEditing={send}
              blurOnSubmit={false}
              editable={!sending}
              accessibilityLabel={t("describeYourIssue")}
            />

            <Pressable
              onPress={send}
              disabled={sending || !text.trim()}
              accessibilityRole="button"
              accessibilityLabel={t("sendMsgSupportReply")}
              style={[
                styles.sendBtn,
                {
                  backgroundColor: d.buttonBottom,
                  opacity: sending || !text.trim() ? 0.55 : 1,
                },
              ]}
            >
              <Icon
                name="send"
                size="small"
                tone="white"
                style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
              />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    );
  }

  /* -----------------------------------------------------
     HELP CENTER SCREEN
  ----------------------------------------------------- */

  return (
    <View style={[styles.screen, { backgroundColor: d.canvasAlt }]}>
      {/* HEADER + SEARCH */}

      <View
        style={[
          styles.topContainer,
          {
            backgroundColor: d.surface,
            borderBottomColor: d.borderSoft,
          },
        ]}
      >
        <DetailHeader flat title={t("hcTitle")} onBack={() => router.back()} />

        <View style={styles.searchWrapper}>
          <View
            style={[
              styles.search,
              {
                flexDirection: rowDir,
                backgroundColor: d.canvasAlt,
                borderColor: d.border,
              },
            ]}
          >
            <View style={[styles.searchIcon, { backgroundColor: d.surface }]}>
              <Icon symbol="search" size="medium" color={d.teal} />
            </View>

            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("hcSearch")}
              placeholderTextColor={d.muted}
              style={[
                styles.searchInput,
                {
                  color: d.ink,
                  textAlign: align,
                },
              ]}
              returnKeyType="search"
              accessibilityLabel={t("hcSearch")}
            />

            {!!query && (
              <Pressable
                onPress={() => setQuery("")}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Icon name="close-circle" size="medium" color={d.muted} />
              </Pressable>
            )}
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* HERO / SUPPORT OPTIONS */}

        {!query && (support.chat || support.calls) ? (
          <FadeUp delay={0}>
            <View
              style={[
                styles.heroCard,
                {
                  borderColor: d.teal + "35",
                  backgroundColor: d.surface,
                },
              ]}
            >
              <View style={[styles.heroTop, { flexDirection: rowDir }]}>
                <GradientTile kind="teal" size={57}>
                  <Icon name="headset-outline" size="large" color="#FFFFFF" />
                </GradientTile>

                <View
                  style={[styles.heroBadge, { backgroundColor: d.canvasAlt }]}
                >
                  <View
                    style={[styles.onlineDot, { backgroundColor: d.teal }]}
                  />
                  <Text style={[styles.heroBadgeText, { color: d.teal }]}>
                    {t("hcTalkToTeam")}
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
                {t("hcTalkToTeam")}
              </Text>

              {!!support.hours && (
                <Text
                  style={[
                    styles.heroDescription,
                    {
                      color: d.text2,
                      textAlign: align,
                    },
                  ]}
                >
                  {t("hcSupportHoursLabel")}: {support.hours}
                </Text>
              )}

              <View style={[styles.supportActions, { flexDirection: rowDir }]}>
                {support.chat && (
                  <LargeButton
                    label={t("hcLiveChat")}
                    height={54}
                    onPress={openChat}
                    icon={<Icon name="chatbubbles" size={20} color="#FFFFFF" />}
                    style={{
                      flex: 1,
                      borderRadius: 18,
                    }}
                  />
                )}

                {support.calls && (
                  <LargeButton
                    label={t("hcCallSupport")}
                    height={54}
                    variant="outline"
                    onPress={() => setCallOpen(true)}
                    icon={<Icon name="call" size={20} color={d.teal} />}
                    style={{
                      flex: 1,
                      borderRadius: 18,
                    }}
                  />
                )}
              </View>

              <View
                style={[
                  styles.heroFooter,
                  {
                    borderTopColor: d.divider,
                    flexDirection: rowDir,
                  },
                ]}
              >
                <Icon name="heart-outline" size="small" color={d.teal} />
                <Text style={[styles.heroFooterText, { color: d.muted }]}>
                  {t("appTagline")}
                </Text>
              </View>
            </View>
          </FadeUp>
        ) : null}

        {!query && lcGuide ? (
          <Pressable
            testID="hc-lc-guide"
            accessibilityRole="button"
            onPress={() => router.push("/lifecycle/guide" as any)}
            style={{ flexDirection: rowDir, alignItems: "center", gap: 12, backgroundColor: d.surface, borderColor: d.border, borderWidth: 1, borderRadius: 18, padding: 14, marginBottom: 16 }}
          >
            <GradientTile kind="teal" size={40}>
              <Icon name="book-outline" size="medium" color="#FFFFFF" />
            </GradientTile>
            <View style={{ flex: 1 }}>
              <Text style={{ ...textStyle("body", "semibold"), color: d.ink, textAlign: align }}>{t("lc2GuideTitle")}</Text>
              <Text style={{ ...textStyle("caption"), color: d.muted, textAlign: align }}>{t("lc2GuideHelpLine")}</Text>
            </View>
            <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size="small" color={d.muted} />
          </Pressable>
        ) : null}

        {!!query && (
          <View style={styles.searchResultHeader}>
            <Text style={[styles.resultCount, { color: d.text2 }]}>
              {shown.reduce((total, group) => total + group.items.length, 0)}{" "}
              {t("hcTitle")}
            </Text>
          </View>
        )}

        {/* FAQ GROUPS */}

        {shown.length === 0 ? (
          <FadeUp delay={40}>
            <View
              style={[
                styles.emptySearchCard,
                {
                  backgroundColor: d.surface,
                  borderColor: d.border,
                },
              ]}
            >
              <GradientTile kind="indigo" size={57}>
                <Icon name="search-outline" size="large" color="#FFFFFF" />
              </GradientTile>

              <Text style={[styles.emptySearchTitle, { color: d.ink }]}>
                {t("hcNoResults")}
              </Text>

              <Pressable
                onPress={() => setQuery("")}
                style={[
                  styles.clearSearchBtn,
                  { backgroundColor: d.canvasAlt },
                ]}
              >
                <Text style={[styles.clearSearchText, { color: d.teal }]}>
                  {t("hcSearch")}
                </Text>
              </Pressable>
            </View>
          </FadeUp>
        ) : (
          shown.map((group, groupIndex) => (
            <View key={group.label} style={styles.faqGroup}>
              <View style={[styles.categoryHeader, { flexDirection: rowDir }]}>
                <GradientTile
                  kind={
                    groupIndex === 0
                      ? "red"
                      : groupIndex === 1
                        ? "amber"
                        : "indigo"
                  }
                  size={40}
                >
                  <Icon name={group.icon} size="medium" color="#FFFFFF" />
                </GradientTile>

                <View style={styles.categoryText}>
                  <HelpSectionHeading title={group.label} color={group.color} />
                </View>
              </View>

              <View style={styles.faqList}>
                {group.items.map((item, index) => (
                  <FAQAccordion
                    key={item.q}
                    item={item}
                    index={index}
                    isOpen={open === item.q}
                    onPress={() => setOpen(open === item.q ? null : item.q)}
                    d={d}
                    isRTL={isRTL}
                  />
                ))}
              </View>
            </View>
          ))
        )}

        {/* CONTACT SUPPORT */}

        {support.chat && (
          <FadeUp delay={160}>
            <View
              style={[
                styles.supportCard,
                {
                  backgroundColor: d.surface,
                  borderColor: d.teal + "40",
                },
              ]}
            >
              <View style={[styles.supportTop, { flexDirection: rowDir }]}>
                <GradientTile kind="teal" size={54}>
                  <Icon name="headset-outline" size="large" color="#FFFFFF" />
                </GradientTile>

                <View
                  style={[
                    styles.supportBadge,
                    { backgroundColor: d.canvasAlt },
                  ]}
                >
                  <View
                    style={[styles.onlineDot, { backgroundColor: d.teal }]}
                  />
                  <Text style={[styles.supportBadgeText, { color: d.teal }]}>
                    {t("chatWithSupport")}
                  </Text>
                </View>
              </View>

              <Text
                style={[
                  styles.supportTitle,
                  {
                    color: d.ink,
                    textAlign: align,
                  },
                ]}
              >
                {t("hcStillStuck")}
              </Text>

              <Text
                style={[
                  styles.supportDescription,
                  {
                    color: d.text2,
                    textAlign: align,
                  },
                ]}
              >
                {t("hcStillStuckBody")}
              </Text>

              <LargeButton
                label={t("hcContactSupport")}
                height={55}
                onPress={openChat}
                style={{
                  marginTop: 17,
                  borderRadius: 18,
                }}
              />

              <View
                style={[
                  styles.supportFooter,
                  {
                    borderTopColor: d.divider,
                    flexDirection: rowDir,
                  },
                ]}
              >
                <Icon symbol="lock" size="small" color={d.muted} />
                <Text style={[styles.supportFooterText, { color: d.muted }]}>
                  {t("abPrivate")}
                </Text>
              </View>
            </View>
          </FadeUp>
        )}

        <View style={styles.bottomSpace} />
      </ScrollView>

      {/* CALL SUPPORT SHEET */}

      <SupportCallSheet
        visible={callOpen}
        onClose={() => setCallOpen(false)}
        onChatInstead={openChat}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },

  /* TOP HEADER */

  topContainer: {
    borderBottomWidth: 1,
  },

  searchWrapper: {
    paddingHorizontal: 16,
    paddingBottom: 15,
  },

  search: {
    minHeight: 57,
    borderRadius: 17,
    paddingHorizontal: 11,
    alignItems: "center",
    borderWidth: 1,
    gap: 11,
  },

  searchIcon: {
    width: 37,
    height: 37,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  searchInput: {
    flex: 1,
    minWidth: 0,
    height: 52,
    ...inputStyle("bodyLarge"),
    padding: 0,
  },

  /* CONTENT */

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 17,
    paddingBottom: 100,
  },

  /* HERO */

  heroCard: {
    padding: 18,
    borderRadius: 23,
    borderWidth: 1,
    marginBottom: 26,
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
    fontSize: 21,
    lineHeight: 30,
  },

  heroDescription: {
    ...textStyle("bodyLarge"),
    lineHeight: 24,
    marginTop: 8,
  },

  supportActions: {
    gap: 10,
    marginTop: 17,
  },

  heroFooter: {
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    marginTop: 16,
    paddingTop: 13,
  },

  heroFooterText: {
    ...textStyle("label", "medium"),
    fontSize: 10,
  },

  /* CATEGORY */

  faqGroup: {
    marginBottom: 26,
  },

  categoryHeader: {
    alignItems: "center",
    marginBottom: 13,
    gap: 11,
  },

  categoryText: {
    flex: 1,
  },

  sectionHeading: {
    width: "100%",
  },

  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  headingLine: {
    flex: 1,
    height: 1.3,
    maxWidth: 38,
    borderRadius: 5,
    opacity: 0.45,
  },

  headingDiamond: {
    width: 7,
    height: 7,
    borderWidth: 1.3,
    borderRadius: 2,
    transform: [{ rotate: "45deg" }],
  },

  sectionTitle: {
    ...textStyle("h3", "bold"),
    fontSize: 14,
    textAlign: "center",
    flexShrink: 1,
  },

  /* FAQ */

  faqList: {
    gap: 10,
  },

  faqItem: {
    borderRadius: 17,
    borderWidth: 1,
    overflow: "hidden",
  },

  questionRow: {
    minHeight: 71,
    paddingHorizontal: 12,
    paddingVertical: 12,
    alignItems: "center",
    gap: 11,
  },

  questionNumber: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },

  questionNumberText: {
    ...textStyle("label", "bold", "mono"),
    fontSize: 10,
  },

  questionText: {
    flex: 1,
    ...textStyle("body", "semibold"),
    lineHeight: 22,
  },

  expandIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },

  answerInner: {
    borderTopWidth: 1,
    marginHorizontal: 14,
    paddingTop: 13,
    paddingBottom: 15,
    paddingHorizontal: 2,
  },

  answerAccent: {
    width: 26,
    height: 3,
    borderRadius: 4,
    marginBottom: 9,
  },

  answerText: {
    ...textStyle("bodyLarge", "regular"),
    lineHeight: 24,
  },

  /* SEARCH EMPTY STATE */

  searchResultHeader: {
    marginBottom: 16,
  },

  resultCount: {
    ...textStyle("bodySmall", "medium"),
  },

  emptySearchCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 25,
    alignItems: "center",
    marginBottom: 22,
  },

  emptySearchTitle: {
    ...textStyle("h3", "semibold"),
    marginTop: 15,
    textAlign: "center",
  },

  clearSearchBtn: {
    paddingHorizontal: 17,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 17,
  },

  clearSearchText: {
    ...textStyle("label", "semibold"),
  },

  /* SUPPORT CARD */

  supportCard: {
    borderRadius: 23,
    borderWidth: 1,
    padding: 18,
    marginTop: 3,
  },

  supportTop: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 17,
  },

  supportBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 30,
  },

  supportBadgeText: {
    ...textStyle("label", "semibold"),
    fontSize: 10,
  },

  supportTitle: {
    ...textStyle("h3", "bold"),
    fontSize: 18,
  },

  supportDescription: {
    ...textStyle("bodyLarge"),
    lineHeight: 24,
    marginTop: 8,
  },

  supportFooter: {
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderTopWidth: 1,
    paddingTop: 13,
    marginTop: 16,
  },

  supportFooterText: {
    ...textStyle("label"),
    fontSize: 10,
  },

  bottomSpace: {
    height: 20,
  },

  /* CHAT */

  chatHeaderInfo: {
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },

  chatHeaderText: {
    flex: 1,
  },

  chatHeaderTitle: {
    ...textStyle("body", "semibold"),
  },

  chatHeaderSub: {
    ...textStyle("bodySmall"),
    marginTop: 2,
  },

  emptyChat: {
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    minHeight: 260,
    paddingHorizontal: 25,
  },

  emptyChatTitle: {
    ...textStyle("h3", "semibold"),
    marginTop: 15,
    textAlign: "center",
  },

  emptyChatText: {
    ...textStyle("body"),
    textAlign: "center",
    marginTop: 7,
    lineHeight: 22,
  },

  messageRow: {
    width: "100%",
    flexDirection: "row",
    marginBottom: 10,
  },

  bubble: {
    maxWidth: "82%",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },

  messageText: {
    ...textStyle("bodyLarge", "regular"),
    lineHeight: 22,
  },

  inputRow: {
    alignItems: "center",
    paddingHorizontal: 13,
    paddingTop: 11,
    paddingBottom: 10,
    borderTopWidth: 1,
    gap: 9,
  },

  chatInput: {
    flex: 1,
    minWidth: 0,
    height: 47,
    borderRadius: 24,
    paddingHorizontal: 17,
    ...inputStyle("bodyLarge", "regular"),
  },

  sendBtn: {
    width: 47,
    height: 47,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
