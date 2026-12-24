// "Pick dates" of the Requests filter sheet (UI/UX G.4): a month calendar where the
// first tap sets the start day and the second the end day (PKT dates, YYYY-MM-DD).
import React from "react";
import LifecycleMonth from "./LifecycleMonth";
import { pickRange, type DateRange } from "../utils/lifecycleListModel";

export default function LifecycleDateRange({ value, onChange, todayKey }: { value: DateRange; onChange: (r: DateRange) => void; todayKey: string }) {
  return (
    <LifecycleMonth
      testID="lc-date-range"
      dayTestID="lc-day"
      start={value.from || todayKey}
      maxMonth={todayKey.slice(0, 7)}
      dayLook={(k) => ({
        selected: k === value.from || k === value.to,
        inRange: !!value.from && !!value.to && k >= value.from && k <= value.to,
        disabled: k > todayKey,
      })}
      onDay={(k) => onChange(pickRange(value, k))}
    />
  );
}
