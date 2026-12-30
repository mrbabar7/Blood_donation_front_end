import React from "react";
import { lifecycleLine } from "../utils/lifecycleListModel";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { SmallButton } from "./DesignKit";
import LifecycleButton from "./LifecycleButton";
import { cardDepth } from "../theme/depth";
import InitialsAvatar from "./InitialsAvatar";
import { useDesign } from "../theme/redesign";
import { lifecycleCardState } from "../utils/lifecycleListModel";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";
import Icon from "./Icon";
import AvailabilitySummary from "./AvailabilitySummary";
import { pktClock, pktKey } from "../utils/lifecycleTime";
import { isRestingDonor } from "../utils/availabilityText";

export type DonorRowData = {
  _id: string;
  fullName: string;
  // Donor's profile photo (canonical User.profilePicture), if they have one.
  profilePicture?: string;
  bloodType: string;
  district: string;
  isAvailable: boolean;
  distanceKm?: number | null;
  // Set instead of distanceKm when the donor turned off "Show exact distance".
  distanceBand?: string | null;
  donorType?: "VOLUNTARY" | "COMPENSATION";
  badge?: "VOLUNTARY_HERO" | null;
  // Resting donors (cooldown window still open). The server sends the UTC instant
  // they return and whether THIS seeker already asked to be notified.
  isResting?: boolean;
  nextAvailableDate?: string | null;
  daysRemaining?: number;
  isSubscribed?: boolean;
  /** This seeker's request state with the donor, from the server. */
  lifecycle?: { openCardId: string | null; rejectionBlockUntil: string | null; pending: number; accepted: number; open?: number; seekability?: number | null } | null;
};

/** View profile + the state button (UI/UX D). */
export type DonorRowLifecycle = {
  onViewProfile: (donor: DonorRowData) => void;
  onSend: (donor: DonorRowData) => void;
  onOpenCard: (cardId: string) => void;
};

// Resting panel: sits under the name, aligned with the text column
// (avatar 40 + 12 gap). Exported so a test/storybook could reuse the constant.
const PANEL_INDENT = 72;

// The donor card used by Seeker Home and by the Guided Search donors list.
// All rows of a list share one bordered surface: the first/last rows carry the
// rounded top/bottom corners and every row after the first draws a divider.
const DonorRow = React.memo(function DonorRow({
  donor,
  onPress,
  districtLabel,
  onToggleAvailabilityNotify,
  availabilityBusy = false,
  lifecycle,
  selected,
  onSelect,
}: {
  donor: DonorRowData;
  /** Makes the whole card open the donor's profile (Guided Search list). */
  onPress?: (donor: DonorRowData) => void;
  /** Localised district name to show when there is no distance. */
  districtLabel?: string;
  /** "Notify me when available" tap on a resting donor (subscribe, or ask to unsubscribe). */
  onToggleAvailabilityNotify?: (donor: DonorRowData) => void;
  /** This donor's subscribe/unsubscribe call is in flight. */
  availabilityBusy?: boolean;
  lifecycle: DonorRowLifecycle;
  /** Donors are chosen for the units of a request (Guided Search): choosing replaces Send request. */
  selected?: boolean;
  onSelect?: (donor: DonorRowData) => void;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const rowDir = isRTL ? "row-reverse" : "row";

  // Status dot + label under the donor's name.
  const statusColor = donor.isAvailable ? d.okIcon : d.muted;
  const statusLabel = donor.isAvailable ? t("availableLabel") : t("restingLabel");

  const lcState = lifecycleCardState(donor, Date.now());
  // A resting donor gets the availability panel instead of a request button.
  const showAvailabilityPanel = lcState === "resting" && !donor.isAvailable;
  const restingWithWindow = showAvailabilityPanel && isRestingDonor(donor);

  const distance =
    donor.distanceKm != null
      ? `${donor.distanceKm} km`
      : donor.distanceBand
        ? `≈ ${donor.distanceBand}`
        : (districtLabel ?? donor.district);

  const Inner: any = onPress ? Pressable : View;
  const innerProps = onPress
    ? { onPress: () => onPress(donor), accessibilityRole: "button" as const }
    : {};

  // Compact card (design): avatar | name, "O+ · 2.8 km", status dot + label | action.
  return (
    <Inner
      {...innerProps}
      style={[
        cardDepth(d.dark, 1),
        {
          backgroundColor: d.surface,
          borderColor: selected ? d.teal : d.dark ? d.border : "#E3EEEA",
          borderWidth: selected ? 2 : 1,
          borderRadius: 22,
          marginBottom: 12,
        },
      ]}
    >
      <View
        style={[
          styles.rowInner,
          {
            flexDirection: rowDir,
            paddingBottom: showAvailabilityPanel ? 10 : 14,
          },
        ]}
      >
        {/* Name initials only: list rows never request the donor's profile photo. */}
        <InitialsAvatar name={donor.fullName} size={46} />
        <View
          style={[
            { flex: 1, minWidth: 0 },
            isRTL
              ? { marginRight: 12, marginLeft: 10 }
              : { marginLeft: 12, marginRight: 10 },
          ]}
        >
          <Text
            numberOfLines={2}
            style={[
              styles.donorName,
              { color: d.ink, textAlign: isRTL ? "right" : "left" },
            ]}
          >
            {donor.fullName}
          </Text>
          <View
            style={{
              flexDirection: rowDir,
              alignItems: "center",
              gap: 5,
              marginTop: 2,
            }}
          >
            <Text style={[styles.donorGroup, { color: d.red }]}>
              {donor.bloodType}
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.donorDistance, { color: d.text2, flexShrink: 1 }]}
            >{isRTL ? `${distance} ·` : `· ${distance}`}</Text>
          </View>
          <View
            style={{
              flexDirection: rowDir,
              alignItems: "center",
              marginTop: 3,
            }}
          >
            <View
              style={[styles.statusDot, { backgroundColor: statusColor }]}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.donorStatus,
                { color: statusColor, flexShrink: 1 },
                isRTL ? { marginRight: 5 } : { marginLeft: 5 },
              ]}
            >
              {statusLabel}
            </Text>
          </View>
          {donor.lifecycle && (donor.lifecycle.pending || donor.lifecycle.accepted || donor.lifecycle.seekability != null) ? (
            <Text testID="donor-seekability" numberOfLines={2} style={[styles.donorStatus, { color: d.text2, marginTop: 2, textAlign: isRTL ? "right" : "left" }]}>
              {lifecycleLine(donor.lifecycle, (k) => t(k as any))}
            </Text>
          ) : null}
        </View>
      </View>
      {showAvailabilityPanel ? (
        <View
          style={[
            styles.panelWrap,
            isRTL
              ? { paddingRight: PANEL_INDENT, paddingLeft: 14 }
              : { paddingLeft: PANEL_INDENT, paddingRight: 14 },
          ]}
        >
          <View
            style={[
              styles.panel,
              { backgroundColor: d.warnBg, borderColor: d.warnBorder },
            ]}
          >
            {restingWithWindow ? (
              <>
                <AvailabilitySummary
                  nextAvailableDate={donor.nextAvailableDate}
                  daysRemaining={donor.daysRemaining}
                />
                <AvailabilityNotifyButton
                  subscribed={!!donor.isSubscribed}
                  busy={availabilityBusy}
                  onPress={() => onToggleAvailabilityNotify?.(donor)}
                  disabled={!onToggleAvailabilityNotify}
                />
              </>
            ) : (
              // Switched off by the donor (no cooldown date): nothing to subscribe
              // to, but the card still explains itself instead of staying blank.
              <View style={{ flexDirection: rowDir, alignItems: "center" }}>
                <Icon name="time-outline" size="small" color={d.warnIcon} />
                <Text
                  style={[
                    styles.panelText,
                    { color: d.warnText, textAlign: isRTL ? "right" : "left" },
                    isRTL ? { marginRight: 8 } : { marginLeft: 8 },
                  ]}
                >
                  {t("availNotAcceptingNow")}
                </Text>
              </View>
            )}
          </View>
        </View>
      ) : null}
      <LifecycleActions donor={donor} state={lcState} handlers={lifecycle} selected={selected} onSelect={onSelect} />
    </Inner>
  );
});

// View profile + Send request / Open request / disabled Send request with its reason (UI/UX D).
function LifecycleActions({ donor, state, handlers, selected, onSelect }: { donor: DonorRowData; state: "open" | "blocked" | "resting" | "send"; handlers: DonorRowLifecycle; selected?: boolean; onSelect?: (donor: DonorRowData) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const first = (donor.fullName || "").trim().split(/\s+/)[0] || donor.fullName;
  let line: string | null = null;
  if (state === "open") line = t("lc2OpenRequestLine").replace("{name}", isRTL ? `\u200F${first}\u200F` : first);
  if (state === "blocked" && donor.lifecycle?.rejectionBlockUntil) {
    const until = Date.parse(donor.lifecycle.rejectionBlockUntil);
    const sameDay = pktKey(until) === pktKey(Date.now());
    const time = pktClock(until);
    line = t(sameDay ? "lc2RejectBlockLine" : "lc2RejectBlockLineTomorrow").replace("{name}", isRTL ? `\u200F${first}\u200F` : first).replace("{time}", time);
  }
  return (
    <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 8 }}>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
        <SmallButton label={t("lc2ViewProfile")} variant="outline" height={40} flex onPress={() => handlers.onViewProfile(donor)} />
        {state === "open" ? (
          <SmallButton label={t("lc2OpenRequest")} variant="outline" height={40} flex onPress={() => donor.lifecycle?.openCardId && handlers.onOpenCard(donor.lifecycle.openCardId)} />
        ) : onSelect && state === "send" ? (
          <LifecycleButton testID={`donor-select-${donor._id}`} label={t(selected ? "gsChosen" : "gsChoose")} kind={selected ? "outline" : "primary"} onPress={() => onSelect(donor)} style={{ flex: 1, minHeight: 40, ...(selected ? { borderColor: d.teal, backgroundColor: d.tealTint } : {}) }} />
        ) : state === "send" || state === "blocked" ? (
          <SmallButton label={t("lc2SendRequest")} variant="primary" height={40} flex disabled={state === "blocked"} onPress={() => handlers.onSend(donor)} />
        ) : null}
      </View>
      {line ? <Text style={[styles.panelText, { color: d.text2, textAlign: isRTL ? "right" : "left" }]}>{line}</Text> : null}
    </View>
  );
}

// One compact action under the availability rows.
//  - not subscribed: outline "Notify me when available" with a bell
//  - subscribed:     chip "Alert on" with "Cancel Alert" (tap -> caller asks to confirm)
//  - busy:           spinner, taps ignored (the hook also guards double taps)
function AvailabilityNotifyButton({
  subscribed,
  busy,
  onPress,
  disabled,
}: {
  subscribed: boolean;
  busy: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const label = subscribed ? t("availCancelAlert") : t("notifyMeWhenAvailable");
  const button = (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy || !!disabled, busy }}
      style={({ pressed }) => [
        styles.notifyBtn,
        { flexDirection: isRTL ? "row-reverse" : "row" },
        { backgroundColor: d.surface, borderColor: d.border },
        { opacity: busy ? 1 : disabled ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={d.ink} />
      ) : (
        <Icon
          name={subscribed ? "notifications-off-outline" : "notifications-outline"}
          size="small"
          color={d.ink}
        />
      )}
      <Text
        style={[
          styles.notifyText,
          { color: d.ink },
          isRTL ? { marginRight: 8 } : { marginLeft: 8 },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
  if (!subscribed) return <View style={{ marginTop: 8 }}>{button}</View>;
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
      <View
        testID="avail-alert-on"
        style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, borderColor: d.okBorder, backgroundColor: d.okBg, paddingHorizontal: 10, paddingVertical: 4 }}
      >
        <Icon name="notifications" size={14} color={d.okIcon} />
        <Text style={[styles.panelText, { color: d.okText }]}>{t("availAlertOn")}</Text>
      </View>
      {button}
    </View>
  );
}

export default DonorRow;

const styles = StyleSheet.create({
  rowWrap: { borderLeftWidth: 1, borderRightWidth: 1 },
  rowInner: {
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  donorName: { ...textStyle("button") },
  donorGroup: { ...textStyle("bodySmall", "bold") },
  donorDistance: { ...textStyle("bodySmall", "regular") },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  donorStatus: { ...textStyle("bodySmall", "medium") },
  panelWrap: { paddingBottom: 14 },
  panel: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  panelText: { ...textStyle("label", "medium"), flexShrink: 1 },
  notifyBtn: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  notifyText: {
    ...textStyle("label", "semibold"),
    flexShrink: 1,
    textAlign: "center",
  },
});
