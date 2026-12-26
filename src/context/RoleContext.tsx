import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "./AuthContext";
import {
  loadWorkspace,
  modeOf,
  NO_WORKSPACE,
  saveWorkspace,
  UserRole,
  withMode,
  Workspace,
  WorkspaceMode,
} from "../navigation/workspaceStore";

export type { UserRole, WorkspaceMode };

type RoleState = {
  /** Donor or Seeker. Kept while the person is in Other Services. */
  role: UserRole;
  /** The mode in use: Donor, Seeker or Other Services. */
  mode: WorkspaceMode;
  loadingRole: boolean;
  setMode: (m: WorkspaceMode) => Promise<void>;
  /** Same as setMode: choosing Donor or Seeker leaves Other Services. */
  setRole: (r: UserRole) => Promise<void>;
};

const RoleCtx = createContext<RoleState>({
  role: null,
  mode: null,
  loadingRole: true,
  setMode: async () => {},
  setRole: async () => {},
});

export const RoleProvider = ({ children }: { children: React.ReactNode }) => {
  const { booting, token, user } = useAuth();
  // null = a guest. Another account means another saved workspace.
  const account = token && user?.userId ? String(user.userId) : null;
  const [loaded, setLoaded] = useState<{ account: string | null; workspace: Workspace } | null>(null);
  const ready = !booting && !!loaded && loaded.account === account;
  const workspace = ready ? loaded.workspace : NO_WORKSPACE;

  const live = useRef({ account, workspace });
  live.current = { account, workspace };
  const changes = useRef(0);

  useEffect(() => {
    if (booting) return;
    let cancelled = false;
    const started = changes.current;
    loadWorkspace(account).then((w) => {
      // A choice made while this was loading is newer than what was stored.
      if (!cancelled && started === changes.current) setLoaded({ account, workspace: w });
    });
    return () => {
      cancelled = true;
    };
  }, [booting, account]);

  const setMode = useCallback(async (mode: WorkspaceMode) => {
    const { account: owner, workspace: current } = live.current;
    const next = withMode(current, mode);
    await saveWorkspace(owner, next);
    if (live.current.account !== owner) return; // signed out meanwhile
    changes.current++;
    setLoaded({ account: owner, workspace: next });
  }, []);

  const value = useMemo(
    () => ({ role: workspace.role, mode: modeOf(workspace), loadingRole: !ready, setMode, setRole: setMode }),
    [workspace, ready, setMode],
  );

  return <RoleCtx.Provider value={value}>{children}</RoleCtx.Provider>;
};

export const useRole = () => useContext(RoleCtx);
