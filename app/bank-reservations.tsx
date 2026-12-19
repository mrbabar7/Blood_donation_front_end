import React, { useCallback, useState } from "react";
import { View, Text, ScrollView } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { reservationApi, Reservation } from "../src/api/reservations";
import { apiError } from "../src/api/client";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import ScreenLoader from "../src/components/ScreenLoader";
import { AuthHeader } from "../src/components/AuthKit";
import { Avatar, BloodTag, Card, SmallButton, StatusPill } from "../src/components/DesignKit";
import { timeAgo } from "../src/utils/timeAgo";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";

// For blood-bank owners: reservations people asked them to hold
// (GET /reservations/incoming). Confirm or decline each; the requester is
// notified and sees the status in their Requests tab.
export default function BankReservations() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Reservation[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const load = useCallback(() => {
    reservationApi
      .incoming()
      .then((res) => setItems(res.data.reservations ?? []))
      .catch((err: any) => alert(t("errorTitle"), apiError(err).message))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const answer = async (r: Reservation, action: "confirm" | "decline") => {
    setBusy(r._id);
    try {
      await reservationApi.respond(r._id, action);
      load();
    } catch (err: any) {
      alert(t("errorTitle"), apiError(err).message);
    } finally {
      setBusy(null);
    }
  };

  const pill = (r: Reservation) =>
    r.status === "pending"
      ? ({ kind: "warn", icon: "hourglass", label: t("reqWaitingPill") } as const)
      : r.status === "confirmed"
      ? ({ kind: "ok", icon: "checkCircle", label: t("reqReservationConfirmed") } as const)
      : r.status === "declined"
      ? ({ kind: "neutral", icon: "cancel", label: t("reqDeclined") } as const)
      : ({ kind: "neutral", icon: "cancel", label: t("cancelledStatus") } as const);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={t("reservationsTitle")} onBack={() => router.back()} />
      {loading ? (
        <ScreenLoader />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 17, paddingTop: 15, paddingBottom: 48 }}>
          <Text style={{ ...textStyle("label", "regular"), color: d.text2, marginBottom: 14, textAlign: align }}>{t("reservationsIncomingNote")}</Text>
          {items.length === 0 ? (
            <Card style={{ alignItems: "center", paddingVertical: 28, paddingHorizontal: 20 }}>
              <Icon symbol="storefront" size="large" tone="secondary" />
              <Text style={{ ...textStyle("body"), color: d.text2, marginTop: 12, textAlign: "center" }}>{t("reservationsEmpty")}</Text>
            </Card>
          ) : (
            items.map((r) => (
              <Card key={r._id} style={{ padding: 14, marginBottom: 12 }}>
                <View style={{ flexDirection: rowDir, alignItems: "center" }}>
                  <Avatar letter={r.requesterName || "?"} size={38} />
                  <View style={[{ flex: 1 }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}>
                    <Text style={{ ...textStyle("button"), color: d.ink, textAlign: align }} numberOfLines={1}>{r.requesterName || "—"}</Text>
                    <Text style={{ ...textStyle("bodySmall"), color: d.muted, textAlign: align }} numberOfLines={1}>
                      {r.bankName} · {timeAgo(r.createdAt, t)}
                    </Text>
                  </View>
                  <BloodTag group={r.bloodGroup} />
                </View>
                <View style={{ flexDirection: rowDir, alignItems: "center", justifyContent: "space-between", marginTop: 12 }}>
                  <Text style={{ ...textStyle("label"), color: d.ink }}>
                    {t("reservationUnitsTemplate").replace("{n}", String(r.units)).replace("{group}", r.bloodGroup)}
                  </Text>
                  <StatusPill {...pill(r)} />
                </View>
                {r.status === "pending" && (
                  <View style={{ flexDirection: rowDir, marginTop: 12 }}>
                    <SmallButton label={t("reservationDecline")} variant="outline" ink flex height={44} style={{ borderRadius: 14 }} disabled={busy === r._id} onPress={() => answer(r, "decline")} />
                    <View style={{ width: 8 }} />
                    <SmallButton label={t("reservationConfirm")} variant="primary" flex height={44} style={{ borderRadius: 14 }} disabled={busy === r._id} onPress={() => answer(r, "confirm")} />
                  </View>
                )}
              </Card>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}
