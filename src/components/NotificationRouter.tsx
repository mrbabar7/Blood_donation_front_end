import { useCallback, useEffect, useRef } from "react";
import { useNavigationContainerRef, usePathname, useRouter, useRootNavigationState, useSegments } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import { useNotificationActions } from "../context/NotificationsContext";
import { chatsApi } from "../api/chats";
import { apiError } from "../api/client";
import {
  AnyNotificationTap,
  RouteTarget,
  TapSource,
  ChatNotificationTap,
  chatAccessOutcome,
  chatTarget,
  cardTarget,
  chatsListTarget,
  isLaunchSettled,
  clearPendingNotificationTaps,
  rememberHandledNotification,
  subscribeNotificationTaps,
  takeNextNotificationTap,
} from "../utils/notificationRouting";
import { chatSide, isTab, linkSide, NotificationSide, planOpen } from "../utils/notificationPlan";
import { closeScreensBelow, hasScreensAbove, resetTo } from "../navigation/stackReset";
import { currentLink, signedInStart } from "../navigation/workspaceStore";
import { isActiveChat } from "../utils/chatPresence";
import { within } from "../utils/within";

const CHAT_CHECK_MS = 1500;

export default function NotificationRouter() {
  const router = useRouter();
  const navState = useRootNavigationState();
  const { booting, token, user, unconfirmed } = useAuth();
  const { role, mode, loadingRole, setMode } = useRole();
  const navigation = useNavigationContainerRef();
  const place = String(useSegments()[0] ?? "");
  const { t } = useLanguage();
  const alert = useAlert();
  const { markRead } = useNotificationActions();

  const draining = useRef(false);
  // Latest values for use inside async work / alert callbacks.
  const live = useRef({ role, mode, setMode, router, place });
  live.current = { role, mode, setMode, router, place };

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

  /**
   * Opens a notification's item in the mode it belongs to. A page opens on top of what is
   * showing, unless the mode has to change or the item is a main tab. Those close other
   * pages, so the person is asked first when any are open.
   */
  const open = useCallback(
    async (
      target: string | RouteTarget,
      o: { side: NotificationSide; source: TapSource; hint?: unknown; replace?: boolean },
    ) => {
      const tab = isTab(target);
      const plan = () =>
        planOpen({ side: o.side, tab, mode: live.current.mode, role: live.current.role, hint: o.hint, source: o.source, deep: hasScreensAbove(navigation) });
      const go = async () => {
        const { router: nav, setMode: change } = live.current;
        const { mode: next } = plan();
        if (next) await change(next);
        const inTabs = live.current.place === "(tabs)";
        const start = next ? signedInStart(next) : null;
        if (inTabs && (tab || (start && isTab(start)))) {
          // The tabs are already showing: use them instead of opening a second copy.
          closeScreensBelow(navigation);
          if (tab) nav.navigate(target as any);
        } else if (tab) resetTo(nav, target);
        else if (start) resetTo(nav, start);
        if (tab || target === start) return;
        if (o.replace && !start) nav.replace(target as any);
        else nav.push(target as any);
      };
      if (!plan().ask) return go();
      // Not awaited: other notifications must not wait for the answer.
      alert(t("notifLeaveTitle"), t("notifLeaveBody"), [
        { text: t("notifLeaveStay"), style: "cancel" },
        { text: t("notifLeaveOpen"), onPress: () => void go().catch(() => alert(t("errorTitle"), t("somethingWentWrongTryAgain"))) },
      ]);
    },
    [alert, navigation, t],
  );

  // Chat: re-check with the server that this conversation is still open to
  // this user (participant, not blocked, chat readable) before navigating. A
  // read-only conversation still opens; the screen shows it as read-only.
  // Without an answer in a moment it opens too: the conversation screen makes
  // the same check, and says so itself when it can't load.
  const handleChat = useCallback(
    async (tap: ChatNotificationTap) => {
      const { chat } = tap;
      rememberHandledNotification(chat.notificationId);
      if (chat.notificationId) markRead(chat.notificationId);
      const openList = () => open(chatsListTarget(), { side: "personal", source: tap.source });
      if (!chat.key) {
        await openList();
        return;
      }
      if (isActiveChat(chat.key)) return; // already on screen, where it refreshes itself
      const answer = await within(
        CHAT_CHECK_MS,
        chatsApi.get(chat.key).then(
          () => ({ status: 200, failure: null as any }),
          (failure: any) => ({ status: failure?.response?.status as number | undefined, failure }),
        ),
        { status: undefined, failure: null },
      );
      const outcome = chatAccessOutcome(answer);
      const path = pathRef.current || "";
      if (outcome !== "unavailable") {
        if (isActiveChat(chat.key)) return;
        const target = chatTarget(chat.key);
        // Already inside a (different) conversation: swap it instead of
        // stacking chat screens, so Back still returns to where the user was.
        const inOtherChat = (path.startsWith("/chat/") && !path.startsWith("/chat/shared-location")) || path.startsWith("/conversation/");
        await open(target, { side: chatSide(chat.key), source: tap.source, replace: inOtherChat });
        return;
      }
      alert(
        t("chatUnavailable"),
        apiError(answer.failure).message,
      );
      // An organization's chats are not in the person's own list.
      if (!path.startsWith("/chats") && chatSide(chat.key) !== "services" && !hasScreensAbove(navigation)) await openList();
    },
    [alert, markRead, t, open, navigation],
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
        const onSame = path.startsWith(card.campaignId ? "/lifecycle/campaign/" : "/lifecycle/card/");
        await open(target, { side: "personal", source: anyTap.source, hint: card.role, replace: onSame });
        return;
      }
      // A link made by the server: organization alerts, trips, blood requests, account news.
      const { params, role: hint, notificationId } = anyTap;
      const link = currentLink(anyTap.link);
      rememberHandledNotification(notificationId);
      if (notificationId) markRead(notificationId);
      const extra = link === "/(tabs)/requests" ? { ...params, n: String(Date.now()) } : params; // `n` re-opens the list
      await open(extra ? { pathname: link, params: extra } : link, { side: linkSide(link, hint), source: anyTap.source, hint });
    },
    [markRead, handleChat, open],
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
  // so one can't fire after a later, unrelated login. While the session waits to be
  // confirmed the tap waits with it.
  useEffect(() => {
    if (!booting && !token && !unconfirmed) clearPendingNotificationTaps();
  }, [booting, token, unconfirmed]);

  return null;
}
