import React from "react";
import { Tabs } from "expo-router";

import RequireAuth from "../../src/components/RequireAuth";
import AppTabBar from "../../src/components/AppTabBar";
import WhatsNewModal from "../../src/components/WhatsNewModal";
import AnnouncementModal from "../../src/components/AnnouncementModal";

function CustomTabBar({ state, navigation }: any) {
  return (
    <AppTabBar
      focusedName={state.routes[state.index]?.name}
      routeNames={state.routes.map((route: any) => route.name)}
      onNavigate={(name) => navigation.navigate(name)}
      refreshKey={state.index}
    />
  );
}

export default function TabsLayout() {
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

          tabBarStyle: {
            position: "absolute",
            backgroundColor: "transparent",
            borderTopWidth: 0,
            elevation: 0,
          },
        }}
        tabBar={(props) => <CustomTabBar {...props} />}
      >
        <Tabs.Screen name="home" />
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
