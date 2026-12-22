import React, { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import Icon from "../Icon";
import { apiClient } from "../../api/client";
import { useLanguage } from "../../context/LanguageContext";
import { useAppTheme } from "../../theme/ThemeContext";
import { textStyle } from "../../theme/typography";
import { useOrgText, OrgTextKey } from "../../i18n/organizationTranslations";
import { STATUS_BADGE } from "../../utils/requestLifecycle";
import { donationStepKey, DonationContext, showsRequestCard } from "../../chat/donationContext";

/**
 * The donation request behind a donor and seeker chat: its status, blood group, city and
 * the steps so far, with a link to the request. The server sends it only to the two
 * people in the request. Refreshes when a message arrives (refreshKey).
 */
export default function DonationRequestCard({ requestId, refreshKey }: { requestId: string; refreshKey: number }) {
  const { theme } = useAppTheme();
  const router = useRouter();
  const { t: lt, isRTL } = useLanguage();
  const { t: ot } = useOrgText();
  const [ctx, setCtx] = useState<DonationContext | null>(null);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => {
    if (!requestId) return;
    apiClient
      .get<{ context: DonationContext }>(`/chat/${requestId}/context`)
      .then((r) => setCtx(r.data.context))
      .catch(() => {});
  }, [requestId]);
  useEffect(load, [load, refreshKey]);
  if (!ctx || !showsRequestCard(ctx)) return null;
  const badge = STATUS_BADGE[ctx.status as keyof typeof STATUS_BADGE];
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const toneColor = badge?.tone === "success" ? theme.success ?? "#1B7F3B" : badge?.tone === "danger" ? theme.accent : badge?.tone === "warning" ? "#B26A00" : theme.textSecondary;
  const stepText = (s: string) => {
    const k = donationStepKey(s);
    return k.org ? ot(k.key as OrgTextKey) : lt(k.key as any);
  };
  const time = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(isRTL ? "ur-PK" : "en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={[styles.head, { flexDirection: row }]}>
        <Icon name="water" size={18} color={theme.accent} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.textPrimary, textAlign: align }]} numberOfLines={1}>
            {[ot("dsRequestFor", { group: ctx.bloodGroup }), ctx.city].filter(Boolean).join(" · ")}
          </Text>
          <Text style={[styles.status, { color: toneColor, textAlign: align }]}>{badge ? lt(badge.label as any) : ctx.status}</Text>
        </View>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={18} color={theme.textSecondary} />
      </Pressable>
      {open && (
        <View style={{ marginTop: 8 }}>
          {ctx.history.map((h) => (
            <View key={`${h.status}-${h.at}`} style={[styles.step, { flexDirection: row }]}>
              <View style={[styles.dot, { backgroundColor: theme.border }]} />
              <Text style={[styles.stepText, { color: theme.textPrimary, flex: 1, textAlign: align }]}>{stepText(h.status)}</Text>
              <Text style={[styles.stepText, { color: theme.textSecondary }]}>{time(h.at)}</Text>
            </View>
          ))}
          {!ctx.canWrite && <Text style={[styles.stepText, { color: theme.textSecondary, textAlign: align, marginTop: 6 }]}>{ot("dsChatClosed")}</Text>}
          <Pressable onPress={() => router.push("/(tabs)/requests" as any)} accessibilityRole="link" style={{ marginTop: 8, alignSelf: isRTL ? "flex-end" : "flex-start" }}>
            <Text style={[styles.link, { color: theme.accent }]}>{ot("dsOpenRequests")}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 12, marginBottom: 6, padding: 12, borderRadius: 16, borderWidth: 1 },
  head: { alignItems: "center", gap: 10 },
  title: { ...textStyle("body"), fontWeight: "600" },
  status: { ...textStyle("bodySmall"), marginTop: 2 },
  step: { alignItems: "center", gap: 8, paddingVertical: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stepText: { ...textStyle("bodySmall") },
  link: { ...textStyle("bodySmall"), fontWeight: "600" },
});
