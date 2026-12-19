import { useCallback, useEffect, useRef } from "react";
import { Linking } from "react-native";
import { useRouter, useRootNavigationState, usePathname } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import { useNotificationActions } from "../context/NotificationsContext";
import { donorApi } from "../api/donor";
import { requestsListTarget } from "../utils/notificationRouting";
import { clearPendingEmailRequestId, parseEmailRequestUrl, queueEmailRequestId, readPendingEmailRequestId, subscribeEmailRequestLinks } from "../utils/emailRequestLink";

type RequestContext = { requestId: string; role: "donor" | "seeker"; requestType: "direct"; status: string };

export default function EmailRequestLinkRouter() {
  const router = useRouter();
  const navState = useRootNavigationState();
  const pathname = usePathname();
  const { booting, token, user } = useAuth();
  const { role, loadingRole, setRole } = useRole();
  const { t } = useLanguage();
  const alert = useAlert();
  const { markReadByRequest } = useNotificationActions();
  const running = useRef(false);
  const processPendingRef = useRef<() => void>(() => {});
  const live = useRef({ role, setRole, router });
  live.current = { role, setRole, router };
  const ready = !booting && !!token && !!user && !loadingRole && !!navState?.key && !!role && pathname !== "/role-select" && pathname !== "/login" && !pathname.startsWith("/requests/");

  const openRequest = useCallback((ctx: RequestContext) => {
    const target = requestsListTarget(ctx.role, ctx.requestId, ctx.status);
    live.current.router.navigate({ pathname: target.pathname as any, params: target.params } as any);
    markReadByRequest(ctx.requestId);
  }, [markReadByRequest]);

  const processPending = useCallback(async () => {
    if (!ready || running.current) return;
    running.current = true;
    try {
      const requestId = await readPendingEmailRequestId();
      if (!requestId) return;
      let context: RequestContext;
      try {
        const response = await donorApi.requestContext(requestId);
        context = response.data as RequestContext;
        if (!context?.requestId || !["donor", "seeker"].includes(context.role)) throw new Error("Invalid request context response");
      } catch (error: any) {
        await clearPendingEmailRequestId(requestId);
        const unavailable = error?.response?.status === 404;
        alert(t("requestUnavailableTitle"), unavailable ? t("requestUnavailableBody") : t("requestOpenFailedBody"), [
          { text: "OK", onPress: () => {
            const target = requestsListTarget(live.current.role || "seeker");
            live.current.router.navigate({ pathname: target.pathname as any, params: target.params } as any);
          } },
        ]);
        return;
      }

      const currentRole = live.current.role;
      if (currentRole && currentRole !== context.role) {
        alert(t("notifSwitchModeTitle"), context.role === "donor" ? t("notifSwitchToDonorBody") : t("notifSwitchToSeekerBody"), [
          { text: t("cancel"), style: "cancel", onPress: () => { void clearPendingEmailRequestId(requestId); } },
          { text: t("notifYesSwitch"), onPress: () => {
            void (async () => {
              await clearPendingEmailRequestId(requestId);
              await live.current.setRole(context.role);
              openRequest(context);
            })();
          } },
        ]);
        return;
      }
      if (!currentRole) await live.current.setRole(context.role);
      await clearPendingEmailRequestId(requestId);
      openRequest(context);
    } catch (error) {
      console.warn("[email-request-link] failed to process link", error);
    } finally { running.current = false; }
  }, [ready, alert, t, openRequest]);
  processPendingRef.current = () => { void processPending(); };

  useEffect(() => {
    const handleUrl = (url: string | null) => {
      const requestId = parseEmailRequestUrl(url);
      if (requestId) void queueEmailRequestId(requestId);
    };
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    const subscription = Linking.addEventListener("url", ({ url }) => handleUrl(url));
    const unsubscribe = subscribeEmailRequestLinks(() => processPendingRef.current());
    return () => { subscription.remove(); unsubscribe(); };
  }, []);

  useEffect(() => { if (ready) void processPending(); }, [ready, processPending]);
  return null;
}
