// The person's requests to blood banks, on the Requests screen under the donor requests:
// open ones on Active, the rest on History. Tapping one opens its page.
import React, { useCallback, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import Skeleton from "./Skeleton";
import { bloodRequestApi, type MyBloodRequest } from "../api/bloodRequests";
import { BankButton, BankCard, BankPill, BankText, useBankLook } from "../organizations/BankKit";
import { BagBox, useMoment } from "../organizations/BankParts";
import { leftText, statusPill } from "../organizations/bloodRequests";
import { useStockText } from "../organizations/BloodStockParts";
import { useBloodText } from "../organizations/BloodRequestParts";

/**
 * `refreshKey` changes when the screen is pulled to refresh. `whole`: the list is the page, so
 * it also says when it is empty or couldn't be loaded.
 */
export default function BloodBankRequests({ tab, refreshKey = 0, whole = false }: { tab: "active" | "history"; refreshKey?: number; whole?: boolean }) {
  const { row } = useBankLook();
  const moment = useMoment();
  const router = useRouter();
  const { t } = useStockText();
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
      <BankCard>
        {failed ? (
          <>
            <BankText size="card">{t("brMyListFailed")}</BankText>
            <BankButton label={t("tryAgain")} onPress={load} />
          </>
        ) : list ? (
          <>
            <BankText>{t(tab === "active" ? "brNoneActive" : "brNoneHistory")}</BankText>
            {tab === "active" && <BankButton label={t("brFindBank")} onPress={() => router.push({ pathname: "/directory/[type]", params: { type: "bloodbanks" } })} />}
          </>
        ) : (
          <Skeleton width="70%" height={16} />
        )}
      </BankCard>
    );
  }
  return (
    <View testID="blood-bank-requests" style={{ gap: 12, marginTop: whole ? 0 : 14 }}>
      <BankText size="section">{t("brMyListTitle")}</BankText>
      {list.items.map((r) => {
        const held = r.stage === "reservation";
        const status = t(statusPill("mine", r.status).labelKey);
        const left = held ? leftText(r.holdUntil, t) : null;
        const line = left ? `${t("brCollectWithin")} ${left.text}` : moment(r.closedAt ?? r.sentAt);
        return (
          <Pressable key={r.id} onPress={() => router.push({ pathname: "/blood-request/[id]", params: { id: r.id } })} accessibilityRole="button" accessibilityLabel={`${r.bankName}, ${r.bloodGroup}, ${what(r)}, ${status}`} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
            <BankCard>
              <View style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
                <BankText size="card" style={{ flex: 1 }} numberOfLines={1}>{r.bankName}</BankText>
                <BankPill label={status} tone={held || r.status === "collected" ? "good" : r.open ? "amber" : "plain"} />
              </View>
              <BagBox group={r.bloodGroup} title={what(r)} line={line} />
            </BankCard>
          </Pressable>
        );
      })}
      {list.hasMore && <BankButton label={t("brShowMore")} loading={loadingMore} onPress={more} />}
    </View>
  );
}
