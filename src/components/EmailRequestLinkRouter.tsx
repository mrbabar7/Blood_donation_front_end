import { useCallback, useEffect, useRef } from "react";
import { Linking } from "react-native";
import { useRouter, useRootNavigationState, usePathname } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { useNotificationActions } from "../context/NotificationsContext";
import { cardTarget, isLaunchSettled } from "../utils/notificationRouting";
import { clearPendingEmailRequestId, parseEmailRequestUrl, queueEmailRequestId, readPendingEmailRequestId, subscribeEmailRequestLinks } from "../utils/emailRequestLink";

/**
 * Opens the request behind an email link once the app is ready (signed in, a mode chosen,
 * launch finished). The card screen asks the server for it, which decides the user's side
 * and refuses a request that is not theirs.
 */
export default function EmailRequestLinkRouter() {
  const router = useRouter();
  const navState = useRootNavigationState();
  const pathname = usePathname();
  const { booting, token, user } = useAuth();
  const { mode, loadingRole } = useRole();
  const { markReadByRequest } = useNotificationActions();
  const running = useRef(false);
  const ready = !booting && !!token && !!user && !loadingRole && !!navState?.key && !!mode && isLaunchSettled(pathname) && pathname !== "/role-select" && !["/login", "/otp", "/phone-login"].includes(pathname) && !pathname.startsWith("/requests/");

  const processPending = useCallback(async () => {
    if (!ready || running.current) return;
    running.current = true;
    try {
      const requestId = await readPendingEmailRequestId();
      if (!requestId) return;
      await clearPendingEmailRequestId(requestId);
      router.push(cardTarget(requestId) as any);
      markReadByRequest(requestId);
    } catch (error) {
      console.warn("[email-request-link] failed to process link", error);
    } finally {
      running.current = false;
    }
  }, [ready, router, markReadByRequest]);
  const latest = useRef(processPending);
  latest.current = processPending;

  useEffect(() => {
    const handleUrl = (url: string | null) => {
      const requestId = parseEmailRequestUrl(url);
      if (requestId) void queueEmailRequestId(requestId);
    };
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    const subscription = Linking.addEventListener("url", ({ url }) => handleUrl(url));
    const unsubscribe = subscribeEmailRequestLinks(() => void latest.current());
    return () => { subscription.remove(); unsubscribe(); };
  }, []);

  useEffect(() => { void processPending(); }, [processPending]);
  return null;
}
