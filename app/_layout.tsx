import React, { useEffect } from "react";
import { Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider, useAppTheme } from "../src/theme/ThemeContext";
import { AlertProvider } from "../src/context/AlertContext";
import { ToastProvider } from "../src/context/ToastContext";
import { LogoutProvider } from "../src/context/LogoutContext";
import { AuthProvider } from "../src/context/AuthContext";
import { RoleProvider } from "../src/context/RoleContext";
import { SocketProvider } from "../src/context/SocketContext";
import { NotificationsProvider } from "../src/context/NotificationsContext";
import NotificationRouter from "../src/components/NotificationRouter";
import EmailRequestLinkRouter from "../src/components/EmailRequestLinkRouter";
import { LanguageProvider } from "../src/context/LanguageContext";
import { FeatureFlagProvider } from "../src/context/FeatureFlagContext";
import IncomingCallOverlay from "../src/components/IncomingCallOverlay";
import ChatMessageBannerHost from "../src/components/ChatMessageBanner";
import LifecycleNotificationBannerHost from "../src/components/LifecycleNotificationBanner";
import GlobalCallHost from "../src/components/GlobalCallHost";
import CallNotificationHost from "../src/components/CallNotificationHost";
import OfflineGate from "../src/components/OfflineGate";
import SessionExpiryHost from "../src/components/SessionExpiryHost";
import UpdateRequiredHost from "../src/components/UpdateRequiredHost";
import { ReduxProvider, SessionBridge } from "../src/store/StoreProvider";
import { useAppFonts } from "../src/theme/useAppFonts";
import {
  keepNativeSplash,
  hideNativeSplash,
} from "../src/services/splashService";
import { configureForegroundNotifications } from "../src/services/foregroundNotifications";
import { registerPushHandlers } from "../src/services/pushHandlers";
import { warmSessionCache } from "../src/services/sessionStorage";

keepNativeSplash();

configureForegroundNotifications();

registerPushHandlers();

warmSessionCache();

function NativeSplashGuard() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === "/" || pathname === "") return;
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(hideNativeSplash),
    );
    return () => cancelAnimationFrame(raf);
  }, [pathname]);
  return null;
}

function ThemedStack() {
  const { theme } = useAppTheme();
  return (
    <>
      <StatusBar style={theme.mode === "dark" ? "light" : "dark"} />
      <Stack
        // The first screen after the splash or a sign-in fades in; screens opened from it slide
        screenOptions={({ route, navigation }) => ({
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
          animation: navigation.getState().routes[0]?.key === route.key ? "fade" : "default",
        })}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="permissions" />
        <Stack.Screen name="offline" />
        <Stack.Screen name="guest-home" />
        <Stack.Screen name="login" />
        <Stack.Screen name="otp" />
        <Stack.Screen name="role-select" />
        <Stack.Screen name="requests/[requestId]" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const fontsReady = useAppFonts();
  if (!fontsReady) return null;

  return (
    <SafeAreaProvider>
      <ReduxProvider>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <ThemeProvider>
            <LanguageProvider>
              <AlertProvider>
                <ToastProvider>
                  <AuthProvider>
                    <LogoutProvider>
                      {/* Clears Redux (donor results) when the account changes / signs out. */}
                      <SessionBridge />
                      <FeatureFlagProvider>
                        <RoleProvider>
                          <SocketProvider>
                            <NotificationsProvider>
                              <ThemedStack />
                              <OfflineGate />
                              <NativeSplashGuard />

                              <ChatMessageBannerHost />
                              <LifecycleNotificationBannerHost />

                              <IncomingCallOverlay />

                              <GlobalCallHost />

                              <CallNotificationHost />

                              <SessionExpiryHost />

                              <UpdateRequiredHost />

                              <NotificationRouter />
                              <EmailRequestLinkRouter />
                            </NotificationsProvider>
                          </SocketProvider>
                        </RoleProvider>
                      </FeatureFlagProvider>
                    </LogoutProvider>
                  </AuthProvider>
                </ToastProvider>
              </AlertProvider>
            </LanguageProvider>
          </ThemeProvider>
        </GestureHandlerRootView>
      </ReduxProvider>
    </SafeAreaProvider>
  );
}
