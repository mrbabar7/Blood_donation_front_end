import React, { useCallback, useEffect } from "react";
import { BackHandler } from "react-native";
import { Tabs, useFocusEffect, useRouter, useSegments } from "expo-router";

import RequireAuth from "../../src/components/RequireAuth";
import AppTabBar from "../../src/components/AppTabBar";
import { useRole } from "../../src/context/RoleContext";
import { tabRoute } from "../../src/navigation/tabs";
import WhatsNewModal from "../../src/components/WhatsNewModal";
import AnnouncementModal from "../../src/components/AnnouncementModal";

// Donor and Seeker share one home; Other Services has its own. The bar is the same.
function CustomTabBar({ state, navigation }: any) {
  const { mode } = useRole();
  const focused = state.routes[state.index]?.name;
  const start = tabRoute("home", mode);
  const wrongHome = !!mode && (focused === "home" || focused === "services") && focused !== start;
  useEffect(() => {
    if (wrongHome) navigation.dispatch({ type: "JUMP_TO", payload: { name: start }, target: state.key });
  }, [wrongHome, start, navigation, state.key]);

  return <AppTabBar focusedName={focused} onNavigate={(route) => navigation.navigate(route)} refreshKey={state.index} />;
}

/** Android Back from a tab of Other Services returns to its home, and from there leaves the app. */
function useServicesBack() {
  const { mode } = useRole();
  const router = useRouter();
  const tab = String((useSegments() as string[])[1] ?? "");
  const own = mode === "services" && !!tab;
  useFocusEffect(
    useCallback(() => {
      if (!own) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (tab === "services") BackHandler.exitApp();
        else router.navigate("/(tabs)/services");
        return true;
      });
      return () => sub.remove();
    }, [own, tab, router]),
  );
}

export default function TabsLayout() {
  useServicesBack();
  return (
    <RequireAuth>
      <AnnouncementModal />
      <WhatsNewModal />

      <Tabs
        screenOptions={{
          headerShown: false,

          sceneStyle: {
            backgroundColor: "transparent",
          },
        }}
        tabBar={(props) => <CustomTabBar {...props} />}
      >
        <Tabs.Screen name="home" />
        <Tabs.Screen name="services" />
        <Tabs.Screen name="chats" />
        <Tabs.Screen name="requests" />
        <Tabs.Screen name="calls" />
        <Tabs.Screen name="profile" />

        {/* Keep alerts registered for existing notification navigation. */}
        <Tabs.Screen name="alerts" />
      </Tabs>
    </RequireAuth>
  );
}
