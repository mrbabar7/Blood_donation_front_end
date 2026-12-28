import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import BlockedRow from "../BlockedRow";
import { SettingsSection } from "../SettingsKit";
import { useAlert } from "../../context/AlertContext";
import { useOrgText, OrgTextKey } from "../../i18n/organizationTranslations";
import { conversationsApi } from "../../api/conversations";
import { errorMessage } from "../../organizations/wizard";

type Row = { organizationId: string; name: string; type: string; since: string };

/** Organizations the person blocked from messaging them, with Unblock. Hidden when none. */
export default function BlockedOrganizations() {
  const alert = useAlert();
  const { t: tk } = useOrgText();
  const t = (k: string) => tk(k as OrgTextKey);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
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
    <SettingsSection title={t("blockedOrgsTitle")}>
      {rows.map((r, i) => (
        <BlockedRow
          key={r.organizationId}
          name={r.name}
          detail={t(r.type === "ambulance" ? "orgTypeBloodBankAmb" : r.type === "hospital" ? "orgTypeBloodBankHosp" : "orgTypeBloodBank")}
          busy={busy === r.organizationId}
          disabled={!!busy}
          last={i === rows.length - 1}
          onUnblock={() => unblock(r)}
        />
      ))}
    </SettingsSection>
  );
}
