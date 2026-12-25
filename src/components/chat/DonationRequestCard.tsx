import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import Icon from "../Icon";
import { apiClient } from "../../api/client";
import { useLanguage } from "../../context/LanguageContext";
import { useAppTheme } from "../../theme/ThemeContext";
import { textStyle } from "../../theme/typography";
import { useOrgText } from "../../i18n/organizationTranslations";
import { finalNameKey } from "../../utils/lifecyclePresentation";
import { type DonationContext, showsRequestCard } from "../../chat/donationContext";

/**
 * The request behind a chat that began before the Request Lifecycle: its blood group,
 * city and result, with a link to the request. The server sends it only to the two people
 * in the request. A lifecycle request shows its status on its own card, so nothing here.
 */
export default function DonationRequestCard({ requestId }: { requestId: string }) {
  const { theme } = useAppTheme();
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const { t: ot } = useOrgText();
  const [ctx, setCtx] = useState<DonationContext | null>(null);
  useEffect(() => {
    let alive = true;
    setCtx(null);
    apiClient
      .get<{ context: DonationContext }>(`/chat/${requestId}/context`)
      .then((r) => alive && setCtx(r.data.context))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [requestId]);
  if (!ctx || !showsRequestCard(ctx)) return null;
  const align = isRTL ? "right" : "left";
  return (
    <Pressable
      testID="chat-earlier-request"
      onPress={() => router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: requestId } })}
      accessibilityRole="link"
      style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border, flexDirection: isRTL ? "row-reverse" : "row" }]}
    >
      <Icon name="water" size={18} color={theme.accent} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, { color: theme.textPrimary, textAlign: align }]} numberOfLines={1}>
          {[ot("dsRequestFor", { group: ctx.bloodGroup }), ctx.city].filter(Boolean).join(" · ")}
        </Text>
        <Text style={[styles.status, { color: theme.textSecondary, textAlign: align }]}>{[t(finalNameKey(ctx.status)), ot("dsChatClosed")].join(" · ")}</Text>
      </View>
      <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={theme.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 12, marginBottom: 6, padding: 12, borderRadius: 16, borderWidth: 1, alignItems: "center", gap: 10 },
  title: { ...textStyle("body"), fontWeight: "600" },
  status: { ...textStyle("bodySmall"), marginTop: 2 },
});
