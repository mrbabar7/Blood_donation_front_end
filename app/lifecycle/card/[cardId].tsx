// One request card, for its seeker or donor. LifecycleLiveCard sends the actions.
import React, { useCallback, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { RefreshControl, ScrollView, View } from "react-native";
import AppButton from "../../../src/components/AppButton";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../../src/components/AuthKit";
import ScreenLoader from "../../../src/components/ScreenLoader";
import AppText from "../../../src/components/AppText";
import { useDesign } from "../../../src/theme/redesign";
import { useLanguage } from "../../../src/context/LanguageContext";
import { useNotificationActions } from "../../../src/context/NotificationsContext";
import { requestsV2Api } from "../../../src/api/requests";
import type { LcCardView } from "../../../src/utils/lifecycleCardModel";
import LifecycleLiveCard from "../../../src/components/LifecycleLiveCard";
import { guideSeenKey, guideWasSeen } from "../../../src/utils/lifecycleGuide";
import { useRequestUpdates } from "../../../src/hooks/useRequestUpdates";

export default function LifecycleCardScreen() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const { markReadByRequest } = useNotificationActions();
  const d = useDesign();
  const { t } = useLanguage();
  const [card, setCard] = useState<LcCardView | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  /** Why the card could not be opened: it is gone or not this user's, or loading failed. */
  const [failed, setFailed] = useState<"gone" | "error" | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await requestsV2Api.getCard(String(cardId));
      setCard(res.data.card);
      markReadByRequest(String(cardId)); // its notifications have done their job
      setFailed(null);
    } catch (err: any) {
      const status = err?.response?.status;
      setFailed(status === 403 || status === 404 ? "gone" : "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cardId, markReadByRequest]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useRequestUpdates(load);

  // The "How requests work" guide opens once, from the first request sent or
  // received (J.2), on the side the user is on.
  const guideChecked = useRef(false);
  const cardRole = card && !card.earlier ? card.role : undefined;
  useEffect(() => {
    if (!cardRole || guideChecked.current) return;
    guideChecked.current = true;
    AsyncStorage.getAllKeys()
      .then((keys) => {
        if (guideWasSeen(keys)) return;
        void AsyncStorage.setItem(guideSeenKey, "1");
        router.push({ pathname: "/lifecycle/guide", params: { side: cardRole } } as any);
      })
      .catch(() => {});
  }, [cardRole, router]);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={t("lc2RequestCard")} onBack={() => router.back()} />
      {loading ? (
        <ScreenLoader />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        >
          {card ? (
            <LifecycleLiveCard card={card} onCard={setCard} onReload={load} onHidden={() => router.back()} />
          ) : failed ? (
            <View testID="lc-card-failed" style={{ alignItems: "center", gap: 14, marginTop: 40 }}>
              <AppText variant="body" style={{ color: d.muted, textAlign: "center" }}>
                {t(failed === "gone" ? "requestUnavailableBody" : "requestOpenFailedBody")}
              </AppText>
              {failed === "error" ? <AppButton label={t("retryLabel")} variant="outline" height={46} onPress={() => { setLoading(true); load(); }} /> : null}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}
