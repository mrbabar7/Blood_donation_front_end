// Donor Home "Available for new requests" switch (board 10, Q-DISC-5, RL-52, RL-78).
// Off = no new requests and hidden from discovery; existing cards continue, and the donor is reminded about them.
// The server refuses to turn it off while the donor is committed.
import React, { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect } from "expo-router";
import AppText from "./AppText";
import { Toggle } from "./DesignKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import type { TranslationKey } from "../i18n/translations";
import { apiError } from "../api/client";
import { donorApi } from "../api/donor";
import { donorStanding } from "../profile/donorDetails";
import { switchLockedCommitted } from "../utils/lifecycleListModel";

export default function LifecycleAvailabilitySwitch({
  donor,
  onChanged,
}: {
  donor: { isAvailable: boolean; availabilitySwitch?: boolean | null; nextAvailableDate: string | null } | null;
  onChanged?: () => void;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const [saving, setSaving] = useState(false);
  const [override, setOverride] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      setOverride(null);
    }, []),
  );

  if (!donor) return null;
  // Same rule as the server (utils/availabilitySwitch.js, TB-4).
  const resting = donorStanding(donor) === "resting";
  const stored = typeof donor.availabilitySwitch === "boolean" ? donor.availabilitySwitch : resting ? true : donor.isAvailable !== false;
  const value = override ?? stored;

  const change = async (next: boolean) => {
    setSaving(true);
    setOverride(next);
    try {
      const res = await donorApi.updateProfile({ isAvailable: next });
      const open = Number(res?.data?.openCards ?? 0);
      if (!next && open > 0) alert(tr("lc2SwitchOffTitle"), tr("lc2SwitchOffOpenCards").replace("{n}", String(open)));
      onChanged?.();
    } catch (err: any) {
      setOverride(null);
      alert(tr("lc2SwitchTitle"), switchLockedCommitted(err) ? err.response.data.message || tr("lc2SwitchLocked") : apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View
      testID="lc-availability"
      style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 12, minHeight: 68, paddingHorizontal: 16, paddingVertical: 14 }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: isRTL ? "right" : "left" }}>
          {tr("lc2SwitchTitle")}
        </AppText>
        <AppText variant="bodySmall" style={{ color: d.text2, textAlign: isRTL ? "right" : "left" }}>
          {tr(!value ? "lc2SwitchOffHint" : resting ? "lc2SwitchRestHint" : "lc2SwitchOnHint")}
        </AppText>
      </View>
      <Toggle value={value} disabled={saving} onChange={change} label={tr("lc2SwitchTitle")} />
    </View>
  );
}
