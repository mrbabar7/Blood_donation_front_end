import React from "react";
import { useLocalSearchParams } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import BloodBankPage from "../../src/organizations/BloodBankPage";

// A signed-out visitor sees the same page inside the guest layout.
export default function BloodBankRoute() {
  const params = useLocalSearchParams<{ id: string; group?: string; component?: string }>();
  return (
    <RequireAuth redirectTo={{ pathname: "/guest/blood-bank/[id]", params }}>
      <BloodBankPage />
    </RequireAuth>
  );
}
