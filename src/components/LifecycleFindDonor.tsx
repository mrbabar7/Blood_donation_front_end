// Find Another Donor (UI/UX H.4, I.3): one suggested donor for the same Unit of a
// campaign or an appointment, shown inside a LifecycleSheet.
import React, { useEffect, useState } from "react";
import AppText from "./AppText";
import LifecycleButton from "./LifecycleButton";
import LifecycleDonorSelect from "./LifecycleDonorSelect";
import LifecycleSendLimit from "./LifecycleSendLimit";
import StickyFooter from "./StickyFooter";
import { SheetTitle } from "./LifecycleSheet";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { PickedDonor } from "../utils/donorSelection";
import { useSendLimit } from "../hooks/useSendLimit";
import { formatLeft, lang } from "../utils/lifecycleTime";

export default function LifecycleFindDonor({ title, requestId, unitsTotal, offerLeftMs = 0, busy, onSend }: {
  title: string;
  requestId: string;
  unitsTotal: number;
  /** Streak: how long the offer of suggested donors stays open. */
  offerLeftMs?: number;
  busy: boolean;
  onSend: (donorId: string) => void;
}) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const [value, setValue] = useState<PickedDonor[]>([]);
  const picked = value[0] ?? null;
  const { limit, reload } = useSendLimit(1);
  // After a send that was refused the numbers may have changed
  useEffect(() => {
    if (!busy) reload();
  }, [busy, reload]);
  const line = (text: string) => <AppText variant="caption" style={{ color: d.muted, textAlign: isRTL ? "right" : "left" }}>{text}</AppText>;
  return (
    <>
      <SheetTitle>{title}</SheetTitle>
      {line(`${t("lc2PickOne")}${offerLeftMs > 0 ? ` ${t("lc2OfferOpenFor").replace("{left}", formatLeft(offerLeftMs, lang(language)))}` : ""}`)}
      <LifecycleDonorSelect mode="one" requestId={requestId} value={value} onChange={setValue} limitLeft={limit?.remaining ?? null} />
      <LifecycleSendLimit limit={limit} needed={1} />
      {line(t("lc2SameUnitHint").replace("{n}", String(unitsTotal)))}
      {line(t("lc2NotSuggested"))}
      <StickyFooter>
        <LifecycleButton
          testID="lc-find-send"
          kind="primary"
          label={picked ? t("lc2SendTo").replace("{name}", picked.name) : t("lc2Send")}
          disabled={!picked || limit?.remaining === 0}
          busy={busy}
          onPress={() => { if (picked) onSend(picked.id); }}
        />
      </StickyFooter>
    </>
  );
}
