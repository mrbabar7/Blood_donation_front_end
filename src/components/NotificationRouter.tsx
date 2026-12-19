import { useCallback, useEffect, useRef } from "react";
import { useRouter, useRootNavigationState } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import { useNotificationActions } from "../context/NotificationsContext";
import { donorApi } from "../api/donor";
import {
  NotificationRole,
  NotificationTap,
  RequestContext,
  clearPendingNotificationTaps,
  rememberHandledNotification,
  requestsListTarget,
  resolveRouteTarget,
  subscribeNotificationTaps,
  takeNextNotificationTap,
} from "../utils/notificationRouting";

export default function NotificationRouter() {
  const router = useRouter();
  const navState = useRootNavigationState();
  const { booting, token, user } = useAuth();
  const { role, loadingRole, setRole } = useRole();
  const { t } = useLanguage();
  const alert = useAlert();
  const { markRead, markReadByRequest } = useNotificationActions();

  const draining = useRef(false);
  // Latest values for use inside async work / alert callbacks.
  const live = useRef({ role, setRole, router });
  live.current = { role, setRole, router };

  const ready =
    !booting && !!token && !!user && !loadingRole && !!navState?.key;

  const open = useCallback(
    (
      target: ReturnType<typeof requestsListTarget>,
      requestId: string | null,
    ) => {
      live.current.router.navigate({
        pathname: target.pathname as any,
        params: target.params,
      } as any);
      if (requestId) markReadByRequest(requestId);
    },
    [markReadByRequest],
  );

  const handle = useCallback(
    async (tap: NotificationTap) => {
      const { payload } = tap;
      rememberHandledNotification(payload.notificationId);
      if (payload.notificationId) markRead(payload.notificationId);

      // Blood-bank reservation answers aren't DonationRequests: no lookup, just
      // the seeker's list.
      let ctx: RequestContext | null = null;
      let lookupFailed: "unavailable" | "error" | null = null;
      if (payload.requestType !== "reservation") {
        try {
          const res = await donorApi.requestContext(
            payload.requestId,
            payload.role,
          );
          ctx = res.data as RequestContext;
        } catch (err: any) {
          lookupFailed =
            err?.response?.status === 404 ? "unavailable" : "error";
        }
      }

      // Missing / not yours / lookup failed: message + the list for the mode the
      // user is in now (no mode switch is needed to see "nothing here").
      if (payload.requestType !== "reservation" && !ctx) {
        const activeRole: NotificationRole =
          live.current.role === "donor" ? "donor" : "seeker";
        alert(
          t("requestUnavailableTitle"),
          lookupFailed === "error"
            ? t("requestOpenFailedBody")
            : t("requestUnavailableBody"),
        );
        open(requestsListTarget(activeRole), null);
        return;
      }

      // The API's answer decides the role (it knows which side the user is on).
      const targetRole: NotificationRole = ctx?.role ?? payload.role;
      const target = resolveRouteTarget(payload, ctx);
      const requestId = ctx?.requestId ?? payload.requestId;

      const current = live.current.role;
      if (current === targetRole) {
        open(target, requestId);
        return;
      }
      // No mode chosen yet: nothing to protect, just adopt the intended mode.
      if (current === null) {
        await live.current.setRole(targetRole);
        open(target, requestId);
        return;
      }
      // Other mode: confirm first. Cancel = stay put, no navigation at all.
      alert(
        t("notifSwitchModeTitle"),
        targetRole === "donor"
          ? t("notifSwitchToDonorBody")
          : t("notifSwitchToSeekerBody"),
        [
          { text: t("cancel"), style: "cancel" },
          {
            text: t("notifYesSwitch"),
            onPress: () => {
              (async () => {
                await live.current.setRole(targetRole);
                // Let the tabs re-render for the new mode before navigating.
                setTimeout(() => open(target, requestId), 0);
              })();
            },
          },
        ],
      );
    },
    [alert, markRead, open, t],
  );

  const drain = useCallback(async () => {
    if (draining.current) return;
    draining.current = true;
    try {
      let tap = takeNextNotificationTap();
      while (tap) {
        try {
          await handle(tap);
        } catch (err) {
          console.warn("[notification-router] failed to handle tap", err);
        }
        tap = takeNextNotificationTap();
      }
    } finally {
      draining.current = false;
    }
  }, [handle]);

  // Process whatever is queued as soon as the app is ready, and every time a
  // new tap arrives.
  useEffect(() => {
    if (!ready) return;
    drain();
    const unsub = subscribeNotificationTaps(() => {
      drain();
    });
    return unsub;
  }, [ready, drain]);

  // Auth finished and there is no session: nothing to open. Drop queued taps
  // so one can't fire after a later, unrelated login.
  useEffect(() => {
    if (!booting && !token) clearPendingNotificationTaps();
  }, [booting, token]);

  return null;
}
