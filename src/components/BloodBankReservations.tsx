// The seeker's blood bank reservations, on the Requests screen under the donor requests:
// waiting and confirmed ones on Active, the rest on History. Reservations are answered by
// the blood bank's staff and follow their own rules (routes/reservationRouter.js).
import React, { useCallback, useState } from "react";
import { Linking, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import AppText from "./AppText";
import Icon from "./Icon";
import { Card, SmallButton, StatusPill } from "./DesignKit";
import MessageProviderButton from "./chat/MessageProviderButton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import type { TranslationKey } from "../i18n/translations";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { apiError } from "../api/client";
import { reservationApi, type Reservation } from "../api/reservations";
import { timeAgo } from "../utils/timeAgo";

const isOpen = (r: Reservation) => r.status === "pending" || r.status === "confirmed";

const PILL: Record<Reservation["status"], { kind: "ok" | "warn" | "neutral"; icon: MaterialSymbolName; labelKey: TranslationKey }> = {
  pending: { kind: "warn", icon: "hourglass", labelKey: "reqWaitingPill" },
  confirmed: { kind: "ok", icon: "checkCircle", labelKey: "reqReservationConfirmed" },
  fulfilled: { kind: "ok", icon: "taskAlt", labelKey: "reqResFulfilled" },
  declined: { kind: "neutral", icon: "cancel", labelKey: "reqDeclined" },
  no_show: { kind: "neutral", icon: "cancel", labelKey: "reqResNoShow" },
  expired: { kind: "neutral", icon: "hourglass", labelKey: "reqResExpired" },
  cancelled: { kind: "neutral", icon: "cancel", labelKey: "cancelledStatus" },
};

/** `refreshKey` changes when the screen is pulled to refresh. */
export default function BloodBankReservations({ tab, refreshKey = 0 }: { tab: "active" | "history"; refreshKey?: number }) {
  const d = useDesign();
  const router = useRouter();
  const alert = useAlert();
  const { t, isRTL } = useLanguage();
  const [reservations, setReservations] = useState<Reservation[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await reservationApi.mine();
      setReservations(res.data.reservations ?? []);
    } catch {
      // Keep what is on screen: the donor requests above do not depend on this list.
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
      // refreshKey is a dependency on purpose: a new value loads again
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, refreshKey]),
  );

  const shown = reservations.filter((r) => isOpen(r) === (tab === "active"));
  if (!shown.length) return null;

  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  const cancel = async (r: Reservation) => {
    try {
      await reservationApi.cancel(r._id);
      load();
    } catch (err: any) {
      alert(t("errorTitle"), apiError(err).message);
    }
  };

  const renderOne = (r: Reservation) => {
    const pill = PILL[r.status] ?? PILL.cancelled;
    // What the blood bank said, in one line
    const why =
      r.status === "declined"
        ? t(`reqResWhy_${r.declineReason || "other"}` as TranslationKey)
        : r.status === "expired"
          ? t(r.closedReason === "hold_ended" ? "reqResHoldEnded" : "reqResNoAnswer")
          : "";
    const heldUntil =
      r.status === "confirmed" && r.holdUntil
        ? t("reqResHeldUntil").replace("{time}", new Date(r.holdUntil).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" }))
        : "";
    const canCancel = r.canCancel ?? isOpen(r);
    const findOther = r.status === "declined" || r.status === "expired";
    const loc = r.bank?.location;
    const pin = loc && typeof loc.latitude === "number" && typeof loc.longitude === "number" ? `${loc.latitude},${loc.longitude}` : null;
    const place = pin ?? (r.bank?.address ? encodeURIComponent(r.bank.address) : null);
    const button = { height: 38, style: { borderRadius: 10 } } as const;
    return (
      <Card key={r._id} style={{ padding: 14 }}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
          <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: d.infoBg, alignItems: "center", justifyContent: "center" }}>
            <Icon symbol="storefront" size="medium" color={d.infoIcon} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="button" style={{ color: d.ink, textAlign: align }} numberOfLines={1}>{r.bankName}</AppText>
            <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }} numberOfLines={1}>
              {t("reqReservationMeta").replace("{group}", r.bloodGroup).replace("{ago}", timeAgo(r.createdAt, t))}
            </AppText>
          </View>
          <StatusPill kind={pill.kind} icon={pill.icon} label={t(pill.labelKey)} />
        </View>
        {heldUntil ? <AppText variant="bodySmall" style={{ color: d.ink, textAlign: align, marginTop: 10 }}>{heldUntil}</AppText> : null}
        {why ? <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align, marginTop: 10 }}>{why}</AppText> : null}
        {r.staffNote && (r.status === "confirmed" || r.status === "declined") ? (
          <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align, marginTop: 6 }}>“{r.staffNote}”</AppText>
        ) : null}
        {r.bank?.address && r.status === "confirmed" ? (
          <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align, marginTop: 6 }} numberOfLines={2}>{r.bank.address}</AppText>
        ) : null}
        {canCancel || findOther || r.organizationBacked ? (
          <View style={{ marginTop: 12, flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            {r.organizationBacked ? <MessageProviderButton kind="bloodbank_reservation" refId={r._id} labelKey="convMessageBank" style={{ borderRadius: 10 }} /> : null}
            {r.status === "confirmed" && r.bank?.phone ? <SmallButton label={t("reqResCall")} {...button} onPress={() => Linking.openURL(`tel:${r.bank!.phone}`)} /> : null}
            {r.status === "confirmed" && place ? (
              <SmallButton label={t("reqResDirections")} variant="outline" {...button} onPress={() => Linking.openURL(`https://maps.google.com/?q=${place}`)} />
            ) : null}
            {findOther ? (
              <SmallButton
                label={t("reqResFindOther")}
                variant="outline"
                {...button}
                onPress={() => router.push({ pathname: "/directory/[type]", params: { type: "bloodbanks", group: r.bloodGroup } })}
              />
            ) : null}
            {canCancel ? <SmallButton label={t("cancelRequestLabel")} variant="outline" {...button} onPress={() => cancel(r)} /> : null}
          </View>
        ) : null}
      </Card>
    );
  };

  return (
    <View testID="blood-bank-reservations" style={{ gap: 10, marginTop: 14 }}>
      <AppText variant="label" weight="semibold" style={{ color: d.text2, textAlign: align }}>
        {t("reqReservationsTitle")} · {shown.length}
      </AppText>
      {shown.map(renderOne)}
    </View>
  );
}
