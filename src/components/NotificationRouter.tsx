import { useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter, useRootNavigationState } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import { useNotificationActions } from "../context/NotificationsContext";
import { chatsApi } from "../api/chats";
import { apiError } from "../api/client";
import {
  AnyNotificationTap,
  ChatNotificationTap,
  chatAccessOutcome,
  chatTarget,
  cardTarget,
  chatsListTarget,
  isLaunchSettled,
  clearPendingNotificationTaps,
  rememberHandledNotification,
  requestsListTarget,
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
  const { markRead } = useNotificationActions();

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

  // Chat: re-check with the server that this conversation is still open to
  // this user (participant, not blocked, chat readable) before navigating. A
  // read-only conversation still opens; the screen shows it as read-only.
  const handleChat = useCallback(
    async (tap: ChatNotificationTap) => {
      const { chat } = tap;
      rememberHandledNotification(chat.notificationId);
      if (chat.notificationId) markRead(chat.notificationId);
      const openList = () => {
        const list = chatsListTarget();
        live.current.router.navigate({ pathname: list.pathname as any, params: list.params } as any);
      };
      if (!chat.key) return openList();
      let status: number | undefined;
      let failure: any = null;
      try {
        await chatsApi.get(chat.key);
        status = 200;
      } catch (err: any) {
        failure = err;
        status = err?.response?.status;
      }
      const outcome = chatAccessOutcome(status === undefined ? null : { status });
      const path = pathRef.current || "";
      if (outcome === "open") {
        const target = chatTarget(chat.key);
        // Already inside a (different) conversation: swap it instead of
        // stacking chat screens, so Back still returns to where the user was.
        const inOtherChat = (path.startsWith("/chat/") && !path.startsWith("/chat/shared-location")) || path.startsWith("/conversation/");
        if (inOtherChat) live.current.router.replace(target as any);
        else live.current.router.push(target as any);
        return;
      }
      alert(
        t("chatUnavailable"),
        outcome === "unavailable" ? apiError(failure).message : t("requestOpenFailedBody"),
      );
      if (!path.startsWith("/chats")) openList();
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
        // Open the card; the card screen loads it fresh and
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
      // Blood bank reservation: the seeker's list. In donor mode, ask before switching.
      const { notificationId } = anyTap;
      rememberHandledNotification(notificationId);
      if (notificationId) markRead(notificationId);
      const openList = () => {
        const list = requestsListTarget();
        live.current.router.navigate({ pathname: list.pathname as any, params: list.params } as any);
      };
      if (live.current.role === "seeker") return openList();
      const switchAndOpen = async () => {
        await live.current.setRole("seeker");
        // Let the tabs re-render for the new mode before navigating.
        setTimeout(openList, 0);
      };
      if (live.current.role === null) return switchAndOpen();
      alert(t("notifSwitchModeTitle"), t("notifSwitchToSeekerBody"), [
        { text: t("cancel"), style: "cancel" },
        { text: t("notifYesSwitch"), onPress: () => void switchAndOpen() },
      ]);
    },
    [alert, markRead, t, handleChat],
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
