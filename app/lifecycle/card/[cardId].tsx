// One request card, for its seeker or donor. LifecycleLiveCard sends the actions.
import React, { useCallback, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { RefreshControl, ScrollView, View } from "react-native";
import AppButton from "../../../src/components/AppButton";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../../src/components/AuthKit";
import { StickyFooterOutlet, StickyFooterScope } from "../../../src/components/StickyFooter";
import { RequestCardsSkeleton } from "../../../src/components/LifecycleSkeleton";
import AppText from "../../../src/components/AppText";
import { useDesign } from "../../../src/theme/redesign";
import { useNearEndScope } from "../../../src/hooks/useNearEnd";
import { useLanguage } from "../../../src/context/LanguageContext";
import { useNotificationActions } from "../../../src/context/NotificationsContext";
import { requestsV2Api } from "../../../src/api/requests";
import type { LcCardView } from "../../../src/utils/lifecycleCardModel";
import LifecycleSentBanner from "../../../src/components/LifecycleSentBanner";
import { isStartMethod } from "../../../src/utils/lifecycleStartMethod";
import LifecycleLiveCard from "../../../src/components/LifecycleLiveCard";
import { guideSeenKey, guideWasSeen } from "../../../src/utils/lifecycleGuide";
import { useRequestUpdates } from "../../../src/hooks/useRequestUpdates";

export default function LifecycleCardScreen() {
  // `asked` / `skipped`: this request was just sent. `add`: open the donor list for its Unit.
  const { cardId, asked, skipped, add } = useLocalSearchParams<{ cardId: string; asked?: string; skipped?: string; add?: string }>();
  const [sent, setSent] = useState(!!asked);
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
  const { NearEndScope, scrollProps } = useNearEndScope();
  const guideChecked = useRef(false);
  const cardRole = card?.role;
  useEffect(() => {
    if (!cardRole || sent || guideChecked.current) return; // the "Request sent" message comes first, with a link to the guide
    guideChecked.current = true;
    AsyncStorage.getAllKeys()
      .then((keys) => {
        if (guideWasSeen(keys)) return;
        void AsyncStorage.setItem(guideSeenKey, "1");
        router.push({ pathname: "/lifecycle/guide", params: { side: cardRole } } as any);
      })
      .catch(() => {});
  }, [cardRole, router, sent]);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <AuthHeader title={t("lc2RequestCard")} onBack={() => router.back()} />
      {loading ? (
        <View style={{ padding: 16 }}><RequestCardsSkeleton /></View>
      ) : (
        <StickyFooterScope>
        <ScrollView
          {...scrollProps}
          contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        >
          {card ? (
            <>
              {sent && card.stage === "pending" && !card.final && isStartMethod(card.method) ? (
                <LifecycleSentBanner method={card.method} asked={Number(asked) || 1} name={card.donor.name} skipped={Number(skipped) || 0} onClose={() => setSent(false)} />
              ) : null}
              <NearEndScope>
                <LifecycleLiveCard card={card} onCard={setCard} onReload={load} onHidden={() => router.back()} add={add === "1"} />
              </NearEndScope>
            </>
          ) : failed ? (
            <View testID="lc-card-failed" style={{ alignItems: "center", gap: 14, marginTop: 40 }}>
              <AppText variant="body" style={{ color: d.muted, textAlign: "center" }}>
                {t(failed === "gone" ? "lc2RequestGone" : "lc2CardFailed")}
              </AppText>
              {failed === "error" ? <AppButton label={t("retryLabel")} variant="outline" height={46} onPress={() => { setLoading(true); load(); }} /> : null}
            </View>
          ) : null}
        </ScrollView>
        <StickyFooterOutlet />
        </StickyFooterScope>
      )}
    </View>
  );
}
