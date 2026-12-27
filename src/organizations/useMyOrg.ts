import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { workspaceApi, type WorkspaceOrganization } from "../api/organizations";

// The organizations seen last, so a page opens in its own look and the bar doesn't blink.
const known = new Map<string, WorkspaceOrganization>();

/** One of this member's organizations: null while it is not known yet, or no longer theirs. */
export function useMyOrg(orgId: string) {
  const [org, setOrg] = useState(known.get(orgId) ?? null);
  useFocusEffect(
    useCallback(() => {
      workspaceApi
        .organizations()
        .then((list) => {
          known.clear();
          for (const o of list) known.set(o.id, o);
          setOrg(known.get(orgId) ?? null);
        })
        .catch(() => {});
    }, [orgId]),
  );
  return org;
}
