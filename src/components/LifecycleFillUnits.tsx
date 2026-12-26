// Donors for several open Units at once: after Units were added to a Streak, or when an
// Appointment still has open Units. The same choice as in a new request, one donor per
// Unit, then one tap sends. Every donor is asked on their own (src/utils/askDonors.ts);
// the server checks each of them and the hourly limit.
import React, { useState } from "react";
import { View } from "react-native";
import AppText from "./AppText";
import LifecycleButton from "./LifecycleButton";
import LifecycleDonorSelect from "./LifecycleDonorSelect";
import LifecycleSendLimit from "./LifecycleSendLimit";
import StickyFooter from "./StickyFooter";
import { SheetTitle } from "./LifecycleSheet";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { newIdempotencyKey } from "../api/requests";
import { useSendLimit } from "../hooks/useSendLimit";
import { fillUnits } from "../utils/askDonors";
import type { PickedDonor } from "../utils/donorSelection";
import { errorKey } from "../utils/lifecycleCardModel";
import { limitRefusal } from "../utils/sendLimitModel";

export default function LifecycleFillUnits({ requestId, unitIds, send, onSent, onClose }: {
  requestId: string;
  /** The open Units, in order. */
  unitIds: string[];
  send: (unitId: string, donorId: string, key: string) => Promise<unknown>;
  /** Donors were asked: the request is read again, so its open Units are the server's. */
  onSent: () => void;
  onClose: () => void;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [name, v]) => s.split(`{${name}}`).join(String(v)), t(k as TranslationKey));
  const align = isRTL ? "right" : "left";
  const [value, setValue] = useState<PickedDonor[]>([]);
  const [busy, setBusy] = useState(false);
  const [sends, setSends] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  const { limit, setLimit, reload } = useSendLimit(value.length);
  const chosen = value.slice(0, unitIds.length); // a Unit can close while the seeker chooses

  const submit = async () => {
    if (!chosen.length || busy) return;
    setBusy(true);
    setProblems([]);
    const nameOf = (id: string) => chosen.find((x) => x.id === id)?.name || t("lc2Donor");
    const r = await fillUnits(unitIds, chosen.map((x) => x.id), send, newIdempotencyKey);
    setBusy(false);
    const limited = r.limited ? limitRefusal(r.limited) : null;
    if (limited) setLimit(limited.sendLimit);
    else reload();
    if (r.sent.length) onSent();
    if (!r.failed.length) return onClose();
    // Donors who could not be asked for a passing reason stay chosen, so a tap tries again
    setValue(chosen.filter((x) => r.failed.some((f) => f.id === x.id && (f.code === null || f.code === "SEND_LIMIT_REACHED"))));
    setProblems(r.failed.map((x) => `${nameOf(x.id)}: ${tr(x.code ? errorKey(x.code) : "addNoAnswer")}`));
    setSends((n) => n + 1);
  };

  return (
    <View testID="lc-fill-units" style={{ gap: 12 }}>
      <SheetTitle>{tr("fillTitle", { n: unitIds.length })}</SheetTitle>
      <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("newDonorsUnitsHint")}</AppText>
      <LifecycleDonorSelect mode="units" units={unitIds.length} requestId={requestId} value={chosen} onChange={setValue} limitLeft={limit?.remaining ?? null} reloadKey={sends} />
      <LifecycleSendLimit limit={limit} needed={Math.max(1, chosen.length)} />
      <StickyFooter>
        {problems.length ? (
          <View testID="lc-fill-failed" accessibilityRole="alert" style={{ gap: 4, backgroundColor: d.warnBg, borderWidth: 1, borderColor: d.warnBorder, borderRadius: 14, padding: 12, marginBottom: 10 }}>
            {problems.map((p) => <AppText key={p} variant="bodySmall" style={{ color: d.warnText, textAlign: align }}>{p}</AppText>)}
          </View>
        ) : null}
        <LifecycleButton
          testID="lc-fill-send"
          kind="primary"
          label={chosen.length === 1 ? tr("lc2SendTo", { name: chosen[0].name || t("lc2Donor") }) : chosen.length ? tr("newSendToN", { n: chosen.length }) : t("lc2Send")}
          disabled={!chosen.length || (!!limit && chosen.length > limit.remaining)}
          busy={busy}
          onPress={submit}
          style={{ minHeight: 50 }}
        />
      </StickyFooter>
    </View>
  );
}
