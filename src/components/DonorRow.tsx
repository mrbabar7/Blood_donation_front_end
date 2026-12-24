import React from "react";
import { lifecycleLine } from "../utils/lifecycleListModel";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { SmallButton, StatusPill } from "./DesignKit";
import { cardDepth } from "../theme/depth";
import InitialsAvatar from "./InitialsAvatar";
import { useDesign } from "../theme/redesign";
import { lifecycleCardState } from "../utils/lifecycleListModel";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";
import Icon from "./Icon";
import {
  badgeFor,
  isAcceptedFamily,
  needsRenotifyLabel,
} from "../utils/requestLifecycle";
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
  // Reflects any DonationRequest this seeker already has against this donor:
  // null (never requested) or the canonical DonationRequest.status (utils/requestLifecycle.ts).
  requestStatus?: string | null;
  requestId?: string | null;
  donorType?: "VOLUNTARY" | "COMPENSATION";
  badge?: "VOLUNTARY_HERO" | null;
  // Resting donors (cooldown window still open). The server sends the UTC instant
  // they return and whether THIS seeker already asked to be notified.
  isResting?: boolean;
  nextAvailableDate?: string | null;
  daysRemaining?: number;
  isSubscribed?: boolean;
  /** New Request Lifecycle state for this seeker (server, switch on only). */
  lifecycle?: { openCardId: string | null; rejectionBlockUntil: string | null; pending: number; accepted: number; open?: number; seekability?: number | null } | null;
};

/** With the new Request Lifecycle on: View profile + the state button (UI/UX D). */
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
//
// `notifying` is per card: only the donor whose request is in flight shows
// "Notifying…" (disabled); every other card stays interactive.
const DonorRow = React.memo(function DonorRow({
  donor,
  index,
  total,
  onNotify,
  onChat,
  onComplete,
  notifying = false,
  onPress,
  districtLabel,
  onToggleAvailabilityNotify,
  availabilityBusy = false,
  lifecycle,
}: {
  donor: DonorRowData;
  index: number;
  total: number;
  onNotify: (id: string, bloodType: string) => void;
  onChat: (requestId: string) => void;
  onComplete: (requestId: string, donorId: string) => void;
  notifying?: boolean;
  /** Makes the whole card open the donor's profile (Guided Search list). */
  onPress?: () => void;
  /** Localised district name to show when there is no distance. */
  districtLabel?: string;
  /** "Notify me when available" tap on a resting donor (subscribe, or ask to unsubscribe). */
  onToggleAvailabilityNotify?: (donor: DonorRowData) => void;
  /** This donor's subscribe/unsubscribe call is in flight. */
  availabilityBusy?: boolean;
  /** Set while the server answers engine "v2": the new discovery card states. */
  lifecycle?: DonorRowLifecycle;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const rowDir = isRTL ? "row-reverse" : "row";

  // Status dot + label under the donor's name.
  let statusColor = d.okIcon;
  let statusLabel = donor.isAvailable ? t("availableLabel") : t("restingLabel");
  if (!donor.isAvailable) statusColor = d.muted;
  switch (donor.requestStatus) {
    case "pending":
      statusColor = d.warnIcon;
      statusLabel = t("shRequestSent");
      break;
    case "accepted":
      statusColor = d.okIcon;
      statusLabel = t("acceptedLabel");
      break;
    case "rejected":
      statusColor = d.red;
      statusLabel = t("rejectedLabel");
      break;
    case "completed":
      statusColor = d.muted;
      statusLabel = t("completedStatus");
      break;
    default:
      // Lifecycle states (Locked by Seeker, On Hold, Donation Started, Expired, Released ...):
      // the server's canonical status, with the same badge text as the Requests tab.
      if (
        donor.requestStatus &&
        (isAcceptedFamily(donor.requestStatus) ||
          needsRenotifyLabel(donor.requestStatus))
      ) {
        statusColor = isAcceptedFamily(donor.requestStatus)
          ? d.okIcon
          : d.muted;
        statusLabel = t(badgeFor(donor.requestStatus).label);
      }
  }

  // "Notify" for a never-requested donor, "Re-notify" once the last request closed
  // (expired at 12 h, released, donor could not donate, ...).
  const notifyButton = (variant: "primary" | "outline", again = false) =>
    notifying ? (
      <SmallButton
        label={t("notifyingLabel")}
        variant={variant}
        height={40}
        disabled
        style={{ minWidth: 104 }}
      />
    ) : (
      <SmallButton
        label={again ? t("lcReNotify") : t("notify")}
        variant={variant}
        height={40}
        style={{ minWidth: again ? 110 : 84 }}
        onPress={() => onNotify(donor._id, donor.bloodType)}
      />
    );

  const renderAction = () => {
    // A request in flight always wins, whatever the card showed before.
    if (notifying)
      return notifyButton(
        donor.requestStatus === "rejected" ? "outline" : "primary",
        needsRenotifyLabel(donor.requestStatus),
      );
    switch (donor.requestStatus) {
      case "pending":
        return <StatusPill kind="ok" icon="check" label={t("notifiedLabel")} />;
      case "accepted":
      case "locked":
      case "on_hold":
      case "donation_started":
      case "seeker_not_yet":
      case "donation_agreed":
        return (
          <View style={{ flexDirection: rowDir, alignItems: "center", gap: 8 }}>
            <Pressable
              onPress={() => donor.requestId && onChat(donor.requestId)}
              accessibilityRole="button"
              accessibilityLabel="Chat"
              style={[
                styles.iconBtn,
                { borderWidth: 1, borderColor: d.border },
              ]}
            >
              <Icon symbol="chat" size="medium" tone="primary" />
            </Pressable>
            {/* Mark Complete only exists after the seeker agreed ("Yes, Agree"). */}
            {donor.requestStatus === "donation_agreed" && (
              <Pressable
                onPress={() =>
                  donor.requestId && onComplete(donor.requestId, donor._id)
                }
                accessibilityRole="button"
                accessibilityLabel="Mark complete"
                style={[styles.iconBtn, { backgroundColor: d.buttonBottom }]}
              >
                <Icon symbol="check" size="medium" tone="white" />
              </Pressable>
            )}
          </View>
        );
      case "rejected":
        // A resting donor can't be re-notified either — same gate as the
        // default (never-requested) case below, so no Notify button here.
        return donor.isAvailable ? notifyButton("outline") : null;
      case "completed":
        return (
          <StatusPill
            kind="neutral"
            icon="check"
            label={t("completedStatus")}
          />
        );
      case "expired":
      case "released":
      case "auto_released":
      case "donor_unable":
      case "reported":
        // Closed: back to Notify / Re-notify (a resting donor still gets no button).
        return donor.isAvailable ? notifyButton("primary", true) : null;
      default:
        // Resting donors (recent donation / marked unavailable) never get a
        // live Notify button — mirrors donor-profile/[id].tsx's own gate on
        // donor.isAvailable, and is enforced again server-side in
        // sendBloodRequest.js regardless of what the client shows.
        if (!donor.isAvailable) return null;
        return notifyButton("primary");
    }
  };

  const lcState = lifecycle ? lifecycleCardState(donor, Date.now()) : null;
  const action = lifecycle ? null : renderAction();
  // Every resting donor used to end up here with NO action at all (blank area).
  // The cases that return null above are exactly the resting ones, so they get
  // the availability panel instead; every other state keeps its own action.
  const showAvailabilityPanel = (lifecycle ? lcState === "resting" : action === null) && !donor.isAvailable;
  const restingWithWindow = showAvailabilityPanel && isRestingDonor(donor);

  const first = index === 0;
  const last = index === total - 1;
  const distance =
    donor.distanceKm != null
      ? `${donor.distanceKm} km`
      : donor.distanceBand
        ? `≈ ${donor.distanceBand}`
        : (districtLabel ?? donor.district);

  const Inner: any = onPress ? Pressable : View;
  const innerProps = onPress
    ? { onPress, accessibilityRole: "button" as const }
    : {};

  // Compact card (design): avatar | name, "O+ · 2.8 km", status dot + label | action.
  return (
    <Inner
      {...innerProps}
      style={[
        cardDepth(d.dark, 1),
        {
          backgroundColor: d.surface,
          borderColor: d.dark ? d.border : "#E3EEEA",
          borderWidth: 1,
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
            numberOfLines={1}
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
              marginTop: 2,
            }}
          >
            <Text style={[styles.donorGroup, { color: d.red }]}>
              {donor.bloodType}
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.donorDistance, { color: d.text2, flexShrink: 1 }]}
            >{` · ${distance}`}</Text>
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
          {lifecycle && donor.lifecycle && (donor.lifecycle.pending || donor.lifecycle.accepted || donor.lifecycle.seekability != null) ? (
            <Text testID="donor-seekability" numberOfLines={1} style={[styles.donorStatus, { color: d.text2, marginTop: 2, textAlign: isRTL ? "right" : "left" }]}>
              {lifecycleLine(donor.lifecycle, (k) => t(k as any))}
            </Text>
          ) : null}
        </View>
        {action ? <View style={{ flexShrink: 0 }}>{action}</View> : null}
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
      {lifecycle && lcState ? (
        <LifecycleActions donor={donor} state={lcState} handlers={lifecycle} />
      ) : null}
    </Inner>
  );
});

// View profile + Send request / Open request / disabled Send request with its reason (UI/UX D).
function LifecycleActions({ donor, state, handlers }: { donor: DonorRowData; state: "open" | "blocked" | "resting" | "send"; handlers: DonorRowLifecycle }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const first = (donor.fullName || "").trim().split(/\s+/)[0] || donor.fullName;
  let line: string | null = null;
  if (state === "open") line = t("lc2OpenRequestLine").replace("{name}", first);
  if (state === "blocked" && donor.lifecycle?.rejectionBlockUntil) {
    const until = Date.parse(donor.lifecycle.rejectionBlockUntil);
    const sameDay = pktKey(until) === pktKey(Date.now());
    const time = pktClock(until);
    line = t(sameDay ? "lc2RejectBlockLine" : "lc2RejectBlockLineTomorrow").replace("{name}", first).replace("{time}", time);
  }
  return (
    <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 8 }}>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
        <SmallButton label={t("lc2ViewProfile")} variant="outline" height={40} flex onPress={() => handlers.onViewProfile(donor)} />
        {state === "open" ? (
          <SmallButton label={t("lc2OpenRequest")} variant="outline" height={40} flex onPress={() => donor.lifecycle?.openCardId && handlers.onOpenCard(donor.lifecycle.openCardId)} />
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
  if (!subscribed) return button;
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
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
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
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
    marginTop: 8,
  },
  notifyText: {
    ...textStyle("label", "semibold"),
    flexShrink: 1,
    textAlign: "center",
  },
});
