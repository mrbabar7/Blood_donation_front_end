import React from "react";
import RequireAuth from "../src/components/RequireAuth";
import MovedToWorkspace from "../src/organizations/MovedToWorkspace";

// Retired in F10: blood bank reservations are answered in the organization workspace
// (app/organization/reservations/[orgId].tsx). Old links land here and are sent on.
export default function BankReservations() {
  return (
    <RequireAuth redirectTo="/login">
      <MovedToWorkspace target="reservations" />
    </RequireAuth>
  );
}
