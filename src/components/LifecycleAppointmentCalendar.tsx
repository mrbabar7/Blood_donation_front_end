// Appointment date (board 20, UI/UX I.1): a date-only calendar in PKT. Days that are
// over are crossed out. A day within 6 hours of its start can be tapped, but only
// says that it is too soon and offers a Simple Request instead. The server checks again.
import React, { useState } from "react";
import { View } from "react-native";
import AppText from "./AppText";
import LifecycleButton from "./LifecycleButton";
import LifecycleMonth from "./LifecycleMonth";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { appointmentDayState, lastAppointmentMonth } from "../utils/lifecycleAppointmentModel";
import { lang, pktKey, shortDay } from "../utils/lifecycleTime";

export default function LifecycleAppointmentCalendar({
  value,
  onChange,
  onUseSimple,
}: {
  value: string | null;
  onChange: (key: string) => void;
  /** Shown with the "too soon" note where a Simple Request can be sent instead. */
  onUseSimple?: () => void;
}) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const [tooSoon, setTooSoon] = useState<string | null>(null);
  const today = pktKey(Date.now());
  return (
    <View style={{ gap: 8 }}>
      <LifecycleMonth
        testID="lc-appt-calendar"
        dayTestID="lc-appt-day"
        caption={t("lc2TimesInPkt")}
        start={value || today}
        minMonth={today.slice(0, 7)}
        maxMonth={lastAppointmentMonth(Date.now())}
        dayLook={(k) => {
          const state = appointmentDayState(k, Date.now());
          return {
            selected: k === value,
            disabled: state === "past",
            crossed: state === "past",
            muted: state === "too_soon",
            note: state === "past" ? t("lc2CalPast") : state === "too_soon" ? t("lc2CalTooSoon") : undefined,
          };
        }}
        onDay={(k) => {
          if (appointmentDayState(k, Date.now()) === "too_soon") {
            setTooSoon(k);
            return;
          }
          setTooSoon(null);
          onChange(k);
        }}
      />
      {tooSoon ? (
        <View testID="lc-appt-too-soon" accessibilityLiveRegion="polite" style={{ backgroundColor: d.warnBg, borderColor: d.warnBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 }}>
          <AppText variant="bodySmall" style={{ color: d.warnText, textAlign: isRTL ? "right" : "left" }}>
            {t("lc2ApptTooSoon").replace("{date}", shortDay(tooSoon, lang(language)))}
          </AppText>
          {onUseSimple ? <LifecycleButton testID="lc-appt-use-simple" label={t("lc2ApptUseSimple")} onPress={onUseSimple} /> : null}
        </View>
      ) : null}
    </View>
  );
}
