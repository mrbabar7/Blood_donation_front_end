import React from "react";
import RequireAuth from "../../src/components/RequireAuth";
import MovedToWorkspace from "../../src/organizations/MovedToWorkspace";

// Retired in F10: blood stock is kept in the organization workspace
// (app/organization/inventory/[orgId].tsx). Old links land here and are sent on.
export default function ManageStock() {
  return (
    <RequireAuth redirectTo="/login">
      <MovedToWorkspace target="inventory" />
    </RequireAuth>
  );
}
