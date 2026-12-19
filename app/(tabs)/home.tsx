import React from "react";
import { useRole } from "../../src/context/RoleContext";
import DonorDashboard from "../../src/screens/DonorDashboard";
import SeekerDashboard from "../../src/screens/SeekerDashboard";

export default function Home() {
  const { role } = useRole();
  return role === "seeker" ? <SeekerDashboard /> : <DonorDashboard />;
}
