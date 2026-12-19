import React, { useCallback, useMemo, useRef, useState } from "react";
import AppModal from "../components/AppModal";
import { useActionToast } from "../components/ActionToast";
import { useLanguage } from "../context/LanguageContext";
import { seekerApi } from "../api/seeker";
import { apiError } from "../api/client";

// "Notify me when available" for RESTING donor cards (Seeker Home + Guided Search).
//
// The hook owns only the interaction: the in-flight guard, the unsubscribe
// confirmation, the success toast and the error modal. The caller owns the
// donor list, so it applies the returned patch to its own data (Redux store on
// Seeker Home, local state in Guided Search) via `onPatch` — that is what makes
// the card update immediately after the server confirms.
//
//   const availability = useAvailabilityNotify(onPatch);
//   <DonorRow onToggleAvailabilityNotify={availability.toggle}
//             availabilityBusy={!!availability.busy[donor._id]} />
//   {availability.ui}            // toast + confirm/error modals, render once
//
// Server is authoritative: nothing changes locally until the API call succeeds.

export type AvailabilityPatch = {
  isSubscribed?: boolean;
  isAvailable?: boolean;
  isResting?: boolean;
  nextAvailableDate?: string | null;
};
export type AvailabilityDonor = { _id: string; fullName: string; isSubscribed?: boolean };

export function useAvailabilityNotify(onPatch: (donorId: string, patch: AvailabilityPatch) => void) {
  const { t } = useLanguage();
  const { toast, showToast } = useActionToast();
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  // Synchronous guard: two taps in the same frame must never send two requests
  // (state updates are async, a ref is not).
  const inflight = useRef<Record<string, boolean>>({});
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; name: string } | null>(null);
  const [errorModal, setErrorModal] = useState<{ title: string; message: string } | null>(null);

  const setBusyFor = useCallback((id: string, on: boolean) => {
    inflight.current[id] = on;
    setBusy((b) => {
      if (on) return { ...b, [id]: true };
      const { [id]: _drop, ...rest } = b;
      return rest;
    });
  }, []);

  const subscribe = useCallback(
    async (donor: AvailabilityDonor) => {
      if (inflight.current[donor._id]) return;
      setBusyFor(donor._id, true);
      try {
        await seekerApi.notifyWhenAvailable(donor._id);
        onPatch(donor._id, { isSubscribed: true });
        showToast(t("notifyMeConfirmTemplate").replace("{name}", (donor.fullName ?? "").split(" ")[0] || donor.fullName));
      } catch (err: any) {
        const code = err?.response?.data?.code;
        if (code === "ALREADY_AVAILABLE") {
          // The cooldown ended while the list was on screen: show the live state.
          onPatch(donor._id, { isSubscribed: false, isAvailable: true, isResting: false, nextAvailableDate: null });
          setErrorModal({ title: t("notifyMeWhenAvailable"), message: t("notifyAlreadyAvailable") });
        } else if (code === "NOT_RESTING") {
          onPatch(donor._id, { isSubscribed: false, isResting: false, nextAvailableDate: null });
          setErrorModal({ title: t("notifyMeFailedTitle"), message: apiError(err).message });
        } else {
          setErrorModal({ title: t("notifyMeFailedTitle"), message: apiError(err).message });
        }
      } finally {
        setBusyFor(donor._id, false);
      }
    },
    [onPatch, setBusyFor, showToast, t],
  );

  const unsubscribe = useCallback(
    async (id: string) => {
      if (inflight.current[id]) return;
      setBusyFor(id, true);
      try {
        await seekerApi.cancelAvailabilityNotify(id);
        onPatch(id, { isSubscribed: false });
        showToast(t("notifyMeCancelled"));
      } catch (err: any) {
        setErrorModal({ title: t("notifyMeFailedTitle"), message: apiError(err).message });
      } finally {
        setBusyFor(id, false);
      }
    },
    [onPatch, setBusyFor, showToast, t],
  );

  // Unsubscribed -> subscribe straight away. Subscribed -> ask first.
  const toggle = useCallback(
    (donor: AvailabilityDonor) => {
      if (inflight.current[donor._id]) return;
      if (donor.isSubscribed) setConfirmTarget({ id: donor._id, name: donor.fullName });
      else subscribe(donor);
    },
    [subscribe],
  );

  const ui = useMemo(
    () => (
      <>
        {toast}
        <AppModal
          visible={!!confirmTarget}
          onClose={() => setConfirmTarget(null)}
          tone="warning"
          icon="notifications-off-outline"
          title={t("availUnsubTitle")}
          message={t("availUnsubBody").replace("{name}", confirmTarget?.name ?? "")}
          buttons={[
            { label: t("cancelLabel"), variant: "outline", onPress: () => setConfirmTarget(null) },
            {
              label: t("availUnsubConfirm"),
              variant: "danger",
              onPress: () => {
                const id = confirmTarget?.id;
                setConfirmTarget(null);
                if (id) unsubscribe(id);
              },
            },
          ]}
        />
        <AppModal
          visible={!!errorModal}
          onClose={() => setErrorModal(null)}
          tone="danger"
          title={errorModal?.title ?? ""}
          message={errorModal?.message ?? ""}
        />
      </>
    ),
    [toast, confirmTarget, errorModal, t, unsubscribe],
  );

  return { toggle, busy, ui };
}
