import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type UserRole = "donor" | "seeker" | null;

const ROLE_KEY = "blood_donation_role";

const RoleCtx = createContext<{
  role: UserRole;
  loadingRole: boolean;
  setRole: (r: UserRole) => Promise<void>;
}>({ role: null, loadingRole: true, setRole: async () => {} });

export const RoleProvider = ({ children }: { children: React.ReactNode }) => {
  const [role, setRoleState] = useState<UserRole>(null);
  const [loadingRole, setLoadingRole] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const stored = (await AsyncStorage.getItem(ROLE_KEY)) as UserRole;
        setRoleState(stored ?? null);
      } catch {
        // Unreadable storage => no saved role. Never leave the splash waiting on it forever.
      } finally {
        setLoadingRole(false);
      }
    })();
  }, []);

  const setRole = useCallback(async (r: UserRole) => {
    if (r) await AsyncStorage.setItem(ROLE_KEY, r);
    else await AsyncStorage.removeItem(ROLE_KEY);
    setRoleState(r);
  }, []);

  const value = useMemo(() => ({ role, loadingRole, setRole }), [role, loadingRole, setRole]);

  return <RoleCtx.Provider value={value}>{children}</RoleCtx.Provider>;
};

export const useRole = () => useContext(RoleCtx);
