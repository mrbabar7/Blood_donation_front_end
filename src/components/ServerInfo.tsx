// About: which server this build talks to and whether it answers. A failed check is
// shown with its reason and can be repeated. Shown on every build.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import AppText from "./AppText";
import { API_URL } from "../config";
import { requestsV2Api } from "../api/requests";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { serverFailure, serverFailureKey, serverHost, type ServerFailure } from "../utils/serverCheck";

export default function ServerInfo() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const [failure, setFailure] = useState<ServerFailure | null>(null);
  const [checking, setChecking] = useState(true);
  const alive = useRef(true);
  const check = useCallback(async () => {
    setChecking(true);
    const result = await requestsV2Api.serverCheck().then(() => null, serverFailure);
    if (!alive.current) return;
    setFailure(result);
    setChecking(false);
  }, []);
  useEffect(() => {
    alive.current = true;
    check();
    return () => {
      alive.current = false;
    };
  }, [check]);

  const align = isRTL ? "right" : "left";
  const line = (testID: string, label: string, value: string, color: string) => (
    <View testID={testID} accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", gap: 12 }}>
      <AppText variant="bodySmall" style={{ color: d.muted }}>{label}</AppText>
      <AppText variant="bodySmall" weight="semibold" style={{ color, flexShrink: 1, textAlign: isRTL ? "left" : "right" }}>{value}</AppText>
    </View>
  );

  return (
    <View testID="server-info" style={{ alignSelf: "stretch", backgroundColor: d.surface, borderRadius: 16, borderWidth: 1, borderColor: failure ? d.warnBorder : d.border, padding: 14, gap: 8, marginVertical: 14 }}>
      {line("about-server", t("lc2ServerLabel"), serverHost(API_URL), d.ink)}
      {line("about-connection", t("lc2ServerStatusLabel"), t(checking ? "lc2ServerChecking" : failure ? "lc2ServerUnavailable" : "lc2ServerConnected"), !checking && failure ? d.warnText : d.ink)}
      {failure && !checking ? (
        <AppText testID="about-server-reason" variant="caption" style={{ color: d.warnText, textAlign: align }}>{tr(serverFailureKey(failure))}</AppText>
      ) : null}
      {checking ? (
        <ActivityIndicator size="small" color={d.teal} />
      ) : failure ? (
        <Pressable testID="about-server-retry" accessibilityRole="button" onPress={check} style={{ minHeight: 44, justifyContent: "center", alignSelf: isRTL ? "flex-end" : "flex-start" }}>
          <AppText variant="label" weight="semibold" style={{ color: d.teal }}>{t("lc2ServerRetry")}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
