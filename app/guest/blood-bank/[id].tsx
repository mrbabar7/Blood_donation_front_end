import React from "react";
import GuestLayout from "../../../src/components/GuestLayout";
import BloodBankPage from "../../../src/organizations/BloodBankPage";

export default function GuestBloodBankRoute() {
  return (
    <GuestLayout>
      <BloodBankPage />
    </GuestLayout>
  );
}
