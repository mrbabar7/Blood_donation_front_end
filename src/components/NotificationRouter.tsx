import { useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter, useRootNavigationState } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import { useNotificationActions } from "../context/NotificationsContext";
import { donorApi } from "../api/donor";
import { chatApi } from "../api/chat";
import { apiError } from "../api/client";
import {
  AnyNotificationTap,
  ChatNotificationTap,
  NotificationRole,
  NotificationTap,
  chatAccessOutcome,
  chatTarget,
  cardTarget,
  chatsListTarget,
  isLaunchSettled,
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

  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  // Authentication and session restore must finish, the navigator must be
  // mounted, and the launch splash must have handed over (it replaces the
  // whole stack, which would throw a destination away) before anything opens.
  const ready =
    !booting &&
    !!token &&
    !!user &&
    !loadingRole &&
    !!navState?.key &&
    isLaunchSettled(pathname);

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

  // Chat: re-check with the server that this conversation is still open to
  // this user (participant, not blocked, chat readable) before navigating. A
  // read-only conversation still opens; the screen shows it as read-only.
  const handleChat = useCallback(
    async (tap: ChatNotificationTap) => {
      const { chat } = tap;
      rememberHandledNotification(chat.notificationId);
      if (chat.notificationId) markRead(chat.notificationId);
      let status: number | undefined;
      let failure: any = null;
      try {
        const res = await chatApi.getThreadPage(chat.requestId, { limit: 1 });
        status = res.status;
      } catch (err: any) {
        failure = err;
        status = err?.response?.status;
      }
      const outcome = chatAccessOutcome(status === undefined ? null : { status });
      const path = pathRef.current || "";
      if (outcome === "open") {
        const target = chatTarget(chat.requestId);
        // Already inside a (different) conversation: swap it instead of
        // stacking chat screens, so Back still returns to where the user was.
        const inOtherChat = path.startsWith("/chat/") && !path.startsWith("/chat/shared-location");
        if (inOtherChat) live.current.router.replace(target as any);
        else live.current.router.push(target as any);
        return;
      }
      alert(
        t("chatUnavailable"),
        outcome === "unavailable" ? apiError(failure).message : t("requestOpenFailedBody"),
      );
      if (!path.startsWith("/chats")) {
        const list = chatsListTarget();
        live.current.router.navigate({ pathname: list.pathname as any, params: list.params } as any);
      }
    },
    [alert, markRead, t],
  );

  const handle = useCallback(
    async (anyTap: AnyNotificationTap) => {
      if (anyTap.kind === "chat") {
        await handleChat(anyTap);
        return;
      }
      if (anyTap.kind === "card") {
        // New Request Lifecycle: open the card; the card screen loads it fresh and
        // shows the history view once it has ended (or a message if it's gone).
        const { card } = anyTap;
        rememberHandledNotification(card.notificationId);
        if (card.notificationId) markRead(card.notificationId);
        const target = cardTarget(card.cardId, card.campaignId);
        const path = pathRef.current || "";
        if (path.startsWith(card.campaignId ? "/lifecycle/campaign/" : "/lifecycle/card/")) live.current.router.replace(target as any);
        else live.current.router.push(target as any);
        return;
      }
      const tap = anyTap as NotificationTap;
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
    [alert, markRead, open, t, handleChat],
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
