import React from "react";
import { View } from "react-native";
import { useRole } from "../../src/context/RoleContext";
import DonorDashboard from "../../src/screens/DonorDashboard";
import SeekerDashboard from "../../src/screens/SeekerDashboard";
import LifecycleDock from "../../src/components/LifecycleDock";

export default function Home() {
  const { role } = useRole();
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>{role === "seeker" ? <SeekerDashboard /> : <DonorDashboard />}</View>
      {/* New Request Lifecycle priority dock (F, N-1): its own band above the tab
          bar; renders nothing unless the server answers engine "v2" and a card is active. */}
      {role === "seeker" || role === "donor" ? <LifecycleDock key={role} role={role} /> : null}
    </View>
  );
}
