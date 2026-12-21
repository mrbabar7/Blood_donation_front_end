// Donor Home "Available for new requests" switch (board 10, Q-DISC-5, RL-52, RL-78).
// Shown only while the server answers engine "v2". Off = no new requests and hidden
// from discovery; existing cards continue, and the donor is reminded about them.
// The server refuses to turn it off while the donor is committed.
import React, { useCallback, useState } from "react";
import { Switch, View } from "react-native";
import { useFocusEffect } from "expo-router";
import AppText from "./AppText";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import type { TranslationKey } from "../i18n/translations";
import { apiError } from "../api/client";
import { donorApi } from "../api/donor";
import { fetchRequestEngine } from "../api/requests";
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
  const [engine, setEngine] = useState<"legacy" | "v2">("legacy");
  const [saving, setSaving] = useState(false);
  const [override, setOverride] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      fetchRequestEngine().then((e) => alive && setEngine(e));
      setOverride(null);
      return () => {
        alive = false;
      };
    }, []),
  );

  if (engine !== "v2" || !donor) return null;
  // Same rule as the server (utils/availabilitySwitch.js, TB-4).
  const resting = !!donor.nextAvailableDate && new Date(donor.nextAvailableDate).getTime() > Date.now();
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
      style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 12, backgroundColor: d.surface, borderRadius: 16, borderWidth: 1, borderColor: d.border, padding: 14, marginTop: 12 }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: isRTL ? "right" : "left" }}>
          {tr("lc2SwitchTitle")}
        </AppText>
        <AppText variant="caption" style={{ color: d.muted, textAlign: isRTL ? "right" : "left" }}>
          {tr(value ? "lc2SwitchOnHint" : "lc2SwitchOffHint")}
        </AppText>
      </View>
      <Switch value={value} disabled={saving} onValueChange={change} accessibilityLabel={tr("lc2SwitchTitle")} />
    </View>
  );
}
