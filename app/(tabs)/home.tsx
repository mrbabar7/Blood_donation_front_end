import React from "react";
import { View } from "react-native";
import { useRole } from "../../src/context/RoleContext";
import DonorDashboard from "../../src/screens/DonorDashboard";
import SeekerDashboard from "../../src/screens/SeekerDashboard";
import ScreenLoader from "../../src/components/ScreenLoader";
import LifecycleDock from "../../src/components/LifecycleDock";

export default function Home() {
  const { role, loadingRole } = useRole();
  // Right after login the saved mode is still being read: never flash the other dashboard.
  if (loadingRole) return <ScreenLoader />;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>{role === "seeker" ? <SeekerDashboard /> : <DonorDashboard />}</View>
      {/* Request status (F, N-1): its own band above the tab bar, shown while a request is active. */}
      {role === "seeker" || role === "donor" ? <LifecycleDock key={role} role={role} /> : null}
    </View>
  );
}
