// Add Another Donor for This Unit / Find Another Donor (RL-04, RL-21), inside the request
// card. The request's own blood group and location are used, so nothing is asked again;
// "Change location" opens the request's edit screen. Every donor gets their own card for
// the same Unit. The server decides who can be asked and whether a new card waits On Hold.
import React, { useState } from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import FadeUp from "./FadeUp";
import Icon from "./Icon";
import LifecycleButton from "./LifecycleButton";
import LifecycleDonorSelect from "./LifecycleDonorSelect";
import StickyFooter from "./StickyFooter";
import LifecycleSendLimit from "./LifecycleSendLimit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { newIdempotencyKey, requestsV2Api } from "../api/requests";
import { limitRefusal } from "../utils/sendLimitModel";
import { useSendLimit } from "../hooks/useSendLimit";
import { askDonors } from "../utils/askDonors";
import type { PickedDonor } from "../utils/donorSelection";
import { errorKey, unitInProgress, type LcCardView } from "../utils/lifecycleCardModel";

export default function LifecycleAddDonor({ card, title, onClose, onEdit, onSent }: {
  card: LcCardView;
  title: string;
  onClose: () => void;
  /** The seeker wants another location: the request's own edit screen. */
  onEdit?: () => void;
  /** Donors were asked: the card is read again, so its list of donors is the server's. */
  onSent: () => void;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [name, v]) => s.split(`{${name}}`).join(String(v)), t(k as TranslationKey));
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const [value, setValue] = useState<PickedDonor[]>([]);
  const [busy, setBusy] = useState(false);
  const [sends, setSends] = useState(0);
  const [result, setResult] = useState<{ names: string[]; held: boolean; problems: string[] } | null>(null);
  const { limit, setLimit, reload } = useSendLimit(value.length);

  const send = async () => {
    if (!card.requestId || !value.length || busy) return;
    setBusy(true);
    setResult(null);
    const nameOf = (id: string) => value.find((x) => x.id === id)?.name || t("lc2Donor");
    const requestId = card.requestId;
    const r = await askDonors(value.map((x) => x.id), (id, key) => requestsV2Api.addDonor(requestId, id, key).then((res) => res.data.card), newIdempotencyKey);
    setBusy(false);
    const limited = r.limited ? limitRefusal(r.limited) : null;
    if (limited) setLimit(limited.sendLimit);
    else reload();
    // Donors who could not be asked for a passing reason stay chosen, so a tap tries again
    const again = r.failed.filter((x) => x.code === null || x.code === "SEND_LIMIT_REACHED").map((x) => x.id);
    setValue(value.filter((x) => again.includes(x.id)));
    setResult({
      names: r.sent.map((x) => nameOf(x.id)),
      held: r.sent.some((x) => x.card.holdReasons.length > 0),
      problems: r.failed.map((x) => `${nameOf(x.id)}: ${tr(x.code ? errorKey(x.code) : "addNoAnswer")}`),
    });
    setSends((n) => n + 1);
    if (r.sent.length) onSent();
  };

  const place = [card.location.city, card.location.province].filter(Boolean).join(", ");
  const sendButton = (
    <LifecycleButton
      testID="lc-add-send"
      kind="primary"
      label={value.length === 1 ? tr("lc2SendTo", { name: value[0].name || t("lc2Donor") }) : value.length ? tr("addSendN", { n: value.length }) : t("lc2Send")}
      disabled={!value.length || (!!limit && value.length > limit.remaining)}
      busy={busy}
      onPress={send}
    />
  );
  return (
    <FadeUp>
      <View testID="lc-add-donor" style={{ gap: 12, borderTopWidth: 1, borderTopColor: d.divider, paddingTop: 12 }}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
          <AppText variant="body" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align, flex: 1 }}>{title}</AppText>
          <Pressable testID="lc-add-close" accessibilityRole="button" accessibilityLabel={t("closeLabel")} hitSlop={6} onPress={onClose} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: d.segment }}>
            <Icon symbol="close" size={20} color={d.text2} />
          </Pressable>
        </View>
        {/* What is reused from the request */}
        <View testID="lc-add-criteria" style={{ flexDirection: row, alignItems: "center", flexWrap: "wrap", gap: 8, backgroundColor: d.segment, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
          <AppText variant="label" weight="bold" style={{ color: d.red }}>{`\u200E${card.bloodGroup}\u200E`}</AppText>
          <Icon symbol="locationOn" size={16} color={d.teal} />
          <AppText variant="label" style={{ color: d.ink, flex: 1, textAlign: align }}>{place}</AppText>
          {onEdit ? (
            <Pressable testID="lc-add-edit" accessibilityRole="button" hitSlop={12} onPress={onEdit}>
              <AppText variant="label" weight="bold" style={{ color: d.teal }}>{t("lc2ChangeLocation")}</AppText>
            </Pressable>
          ) : null}
        </View>
        {result?.names.length ? (
          <View testID="lc-add-sent" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: row, gap: 10, backgroundColor: d.okBg, borderWidth: 1, borderColor: d.okBorder, borderRadius: 14, padding: 12 }}>
            <Icon symbol="checkCircle" size={20} color={d.okIcon} />
            <AppText variant="bodySmall" style={{ color: d.okText, textAlign: align, flex: 1 }}>
              {`${tr("addSentTo", { names: result.names.join(isRTL ? "، " : ", ") })} ${t(result.held ? "addSentHeld" : "addSentPending")}`}
            </AppText>
          </View>
        ) : null}
        {result?.problems.length ? (
          <View testID="lc-add-failed" accessibilityRole="alert" style={{ gap: 4, backgroundColor: d.warnBg, borderWidth: 1, borderColor: d.warnBorder, borderRadius: 14, padding: 12 }}>
            {result.problems.map((p) => <AppText key={p} variant="bodySmall" style={{ color: d.warnText, textAlign: align }}>{p}</AppText>)}
          </View>
        ) : null}
        <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t(unitInProgress(card) ? "addHintHeld" : "addHint")}</AppText>
        {/* Read again when the request moved to another place */}
        <LifecycleDonorSelect key={`${place}|${card.requestEdit?.addressId ?? ""}`} mode="candidates" requestId={card.requestId ?? undefined} value={value} onChange={setValue} limitLeft={limit?.remaining ?? null} reloadKey={sends} />
        {limit && (value.length > limit.remaining || limit.remaining === 0) ? <LifecycleSendLimit limit={limit} needed={Math.max(1, value.length)} /> : null}
        {value.length ? <StickyFooter>{sendButton}</StickyFooter> : sendButton}
        {value.length ? null : <AppText variant="caption" style={{ color: d.muted, textAlign: "center" }}>{t("selPickToSend")}</AppText>}
      </View>
    </FadeUp>
  );
}
