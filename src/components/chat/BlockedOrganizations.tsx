import React, { useCallback, useState } from "react";
import { View, Text } from "react-native";
import { useFocusEffect } from "expo-router";
import { Card, Divider, SmallButton } from "../DesignKit";
import { useDesign } from "../../theme/redesign";
import { textStyle } from "../../theme/typography";
import { useAlert } from "../../context/AlertContext";
import { useOrgText, OrgTextKey } from "../../i18n/organizationTranslations";
import { conversationsApi } from "../../api/conversations";
import { errorMessage } from "../../organizations/wizard";

type Row = { organizationId: string; name: string; type: string; since: string };

/** Organizations the person blocked from messaging them, with Unblock. Hidden when none. */
export default function BlockedOrganizations() {
  const d = useDesign();
  const alert = useAlert();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string) => tk(k as OrgTextKey);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const align = isRTL ? "right" : "left";
  useFocusEffect(
    useCallback(() => {
      conversationsApi.blockedOrganizations().then(setRows).catch(() => {});
    }, []),
  );
  if (!rows.length) return null;
  const unblock = async (r: Row) => {
    setBusy(r.organizationId);
    try {
      await conversationsApi.unblockOrganization(r.organizationId);
      setRows((list) => list.filter((x) => x.organizationId !== r.organizationId));
    } catch (err) {
      alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ marginTop: 24 }}>
      <Text style={{ ...textStyle("bodySmall", "semibold"), color: d.text2, marginBottom: 8, textAlign: align }}>{t("blockedOrgsTitle")}</Text>
      <Card style={{ overflow: "hidden" }}>
        {rows.map((r, i) => (
          <View key={r.organizationId}>
            {i > 0 && <Divider />}
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 15, gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ ...textStyle("body", "semibold"), color: d.ink, textAlign: align }} numberOfLines={1}>{r.name}</Text>
                <Text style={{ ...textStyle("bodySmall"), color: d.muted, textAlign: align }}>
                  {t(r.type === "ambulance" ? "orgTypeBloodBankAmb" : r.type === "hospital" ? "orgTypeBloodBankHosp" : "orgTypeBloodBank")}
                </Text>
              </View>
              <SmallButton label={t("convUnblock")} variant="outline" ink height={38} loading={busy === r.organizationId} style={{ borderRadius: 14 }} onPress={() => unblock(r)} />
            </View>
          </View>
        ))}
      </Card>
    </View>
  );
}
