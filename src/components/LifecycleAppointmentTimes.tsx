// The fixed times of an appointment, all in PKT: "Key times" while choosing the date
// (board 20, UI/UX I.1) and the timeline of a sent request (board 21, I.2).
import React from "react";
import { View } from "react-native";
import AppText from "./AppText";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import type { LcAppointment } from "../api/requests";
import { keyTimes, timelineNow, ZONES } from "../utils/lifecycleAppointmentModel";
import { dayMonth, lang, pktLabel, pktStart } from "../utils/lifecycleTime";

// Board 21: Pending and Accepted, the Choose window, the date
const ZONE = [{ tint: "#FEF0C7", text: "#7C3A00" }, { tint: "#DBE7FE", text: "#1E3A8A" }, { tint: "#CDF5EC", text: "#0F5249" }];
const MARK = { opens: "#1D4ED8", cutoff: "#A3182D", ends: "#0F766E" };

export function AppointmentKeyTimes({ date }: { date: string }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string) => t(k as TranslationKey);
  const align = isRTL ? "right" : "left";
  const colors = [ZONE[0].text, MARK.opens, MARK.cutoff, MARK.ends];
  const times = keyTimes(date);
  return (
    <View testID="lc-appt-key-times" style={{ gap: 10 }}>
      <AppText variant="label" weight="bold" style={{ color: d.ink, textAlign: align }}>{t("lc2ApptKeyTimes").replace("{date}", dayMonth(date, l))}</AppText>
      <View>
        {times.map((x, i) => (
          <View key={x.key} style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 10 }}>
            <View style={{ width: 12, alignItems: "center" }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, marginTop: 4, backgroundColor: colors[i] }} />
              {i < times.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: d.border }} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2, paddingBottom: i < times.length - 1 ? 12 : 0 }}>
              <AppText variant="bodySmall" weight="bold" style={{ color: d.ink, textAlign: align }}>
                {x.at == null ? tr(x.key) : `${(x.start ? pktStart : pktLabel)(new Date(x.at).toISOString(), l)} · ${tr(x.key)}`}
              </AppText>
              <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{tr(`${x.key}Body`)}</AppText>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Three zones on one bar with where "now" is, then each zone and the time that ends it. */
export function AppointmentTimeline({ a, now }: { a: LcAppointment; now: number }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const at = timelineNow(
    { chooseOpensAt: Date.parse(a.chooseOpensAt), cutoff: Date.parse(a.cutoff), dateEnd: Date.parse(a.dateEnd) },
    Date.parse(a.createdAt ?? a.chooseOpensAt),
    now,
  );
  const zones = [
    { text: t("lc2ApptZone1"), mark: MARK.opens, end: `${pktStart(a.chooseOpensAt, l)} · ${t("lc2ApptChooseOpens")}` },
    { text: t("lc2ApptZone2"), mark: MARK.cutoff, end: `${pktStart(a.cutoff, l)} · ${t("lc2ApptCutoff")}` },
    { text: t("lc2ApptZone3"), mark: MARK.ends, end: `${pktLabel(a.dateEnd, l)} · ${t("lc2ApptDateEnds")}` },
  ];
  return (
    <View testID="lc-appt-timeline" style={{ gap: 8 }}>
      <View style={{ height: 22, justifyContent: "center" }}>
        <View style={{ flexDirection: row, height: 14, borderRadius: 7, overflow: "hidden" }}>
          {ZONES.map((share, i) => (
            <View key={i} style={{ flex: share, backgroundColor: ZONE[i].tint, borderColor: zones[i].mark, ...(isRTL ? { borderLeftWidth: 3 } : { borderRightWidth: 3 }) }} />
          ))}
        </View>
        {at.zone == null ? null : (
          <View style={{ position: "absolute", top: 0, width: 6, height: 22, borderRadius: 3, marginHorizontal: -3, backgroundColor: d.ink, borderWidth: 1, borderColor: d.surface, ...(isRTL ? { right: `${at.at * 100}%` } : { left: `${at.at * 100}%` }) }} />
        )}
      </View>
      {zones.map((z, i) => (
        <View key={i} style={{ gap: 6 }}>
          <View style={{ backgroundColor: ZONE[i].tint, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, flexDirection: row, alignItems: "center", gap: 8 }}>
            <AppText variant="caption" weight="semibold" style={{ color: ZONE[i].text, flex: 1, textAlign: align }}>{z.text}</AppText>
            {at.zone === i ? (
              <View testID="lc-appt-now" style={{ backgroundColor: ZONE[i].text, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                <AppText variant="caption" weight="bold" style={{ color: "#FFFFFF" }}>{t("lc2ApptNow")}</AppText>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: row, alignItems: "center", gap: 8, paddingHorizontal: 10 }}>
            <View style={{ width: 3, height: 16, borderRadius: 2, backgroundColor: z.mark }} />
            <AppText variant="caption" weight="bold" style={{ color: i === 1 ? MARK.cutoff : d.ink, flex: 1, textAlign: align }}>{z.end}</AppText>
          </View>
        </View>
      ))}
    </View>
  );
}
