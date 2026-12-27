// The person's requests to blood banks, on the Requests screen under the donor requests:
// open ones on Active, the rest on History. Tapping one opens its page.
import React, { useCallback, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import AppText from "./AppText";
import Skeleton from "./Skeleton";
import { Card, SmallButton, StatusPill } from "./DesignKit";
import { useDesign } from "../theme/redesign";
import { bloodRequestApi, type MyBloodRequest } from "../api/bloodRequests";
import { statusPill } from "../organizations/bloodRequests";
import { useStockText } from "../organizations/BloodStockParts";
import { GroupLabel, TimeLeft, useBloodText } from "../organizations/BloodRequestParts";
import { formatWhen } from "../organizations/wizard";

/**
 * `refreshKey` changes when the screen is pulled to refresh. `whole`: the list is the page, so
 * it also says when it is empty or couldn't be loaded.
 */
export default function BloodBankRequests({ tab, refreshKey = 0, whole = false }: { tab: "active" | "history"; refreshKey?: number; whole?: boolean }) {
  const d = useDesign();
  const router = useRouter();
  const { t, align, row, start } = useStockText();
  const { what } = useBloodText();
  const show = tab === "active" ? "open" : "closed";
  const [list, setList] = useState<{ show: string; items: MyBloodRequest[]; page: number; hasMore: boolean } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const wanted = useRef(show);

  const load = useCallback(async () => {
    wanted.current = show;
    try {
      const r = await bloodRequestApi.mine(show);
      if (wanted.current === show) setList({ show, items: r.items, page: 1, hasMore: r.hasMore });
      setFailed(false);
    } catch {
      setFailed(true);
      // Keep what is on screen: the donor requests above do not depend on this list.
    }
  }, [show]);
  useFocusEffect(
    useCallback(() => {
      load();
      // refreshKey is a dependency on purpose: a new value loads again
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, refreshKey]),
  );
  const more = async () => {
    if (!list || loadingMore) return;
    setLoadingMore(true);
    try {
      const r = await bloodRequestApi.mine(show, list.page + 1);
      setList((x) => (x && x.show === show ? { show, page: x.page + 1, hasMore: r.hasMore, items: [...x.items, ...r.items.filter((n) => !x.items.some((o) => o.id === n.id))] } : x));
    } catch {
      // The button stays, to try again.
    } finally {
      setLoadingMore(false);
    }
  };

  if (!list || list.show !== show || !list.items.length) {
    if (!whole) return null;
    return (
      <Card style={{ padding: 16 }}>
        {failed ? (
          <>
            <AppText variant="button" style={{ color: d.ink, textAlign: align }}>{t("brMyListFailed")}</AppText>
            <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: start }} />
          </>
        ) : list ? (
          <>
            <AppText variant="body" style={{ color: d.text2, textAlign: align }}>{t(tab === "active" ? "brNoneActive" : "brNoneHistory")}</AppText>
            {tab === "active" && <SmallButton label={t("brFindBank")} onPress={() => router.push({ pathname: "/directory/[type]", params: { type: "bloodbanks" } })} style={{ marginTop: 12, alignSelf: start }} />}
          </>
        ) : (
          <Skeleton width="70%" height={16} />
        )}
      </Card>
    );
  }
  return (
    <View testID="blood-bank-requests" style={{ gap: 10, marginTop: whole ? 0 : 14 }}>
      <AppText variant="label" weight="semibold" style={{ color: d.text2, textAlign: align }}>{t("brMyListTitle")}</AppText>
      {list.items.map((r) => {
        const pill = statusPill("mine", r.status);
        return (
          <Pressable key={r.id} onPress={() => router.push({ pathname: "/blood-request/[id]", params: { id: r.id } })} accessibilityRole="button" accessibilityLabel={`${r.bankName}, ${r.bloodGroup}, ${what(r)}, ${t(pill.labelKey)}`} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
            <Card style={{ padding: 14 }}>
              <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
                <GroupLabel group={r.bloodGroup} />
                <View style={{ flex: 1 }}>
                  <AppText variant="button" style={{ color: d.ink, textAlign: align }} numberOfLines={1}>{r.bankName}</AppText>
                  <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{what(r)}</AppText>
                </View>
              </View>
              {r.stage === "reservation" ? <TimeLeft until={r.holdUntil} prefix={t("brCollectWithin")} /> : <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align, marginTop: 6 }}>{formatWhen(r.closedAt ?? r.sentAt)}</AppText>}
              <View style={{ alignSelf: start, marginTop: 10 }}>
                <StatusPill kind={pill.kind} icon={pill.icon} label={t(pill.labelKey)} />
              </View>
            </Card>
          </Pressable>
        );
      })}
      {list.hasMore && <SmallButton label={t("brShowMore")} loading={loadingMore} onPress={more} style={{ alignSelf: "center" }} />}
    </View>
  );
}
