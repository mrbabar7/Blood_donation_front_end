import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { API_URL } from "../config";
import { useAuth } from "./AuthContext";
import { evaluateFlag, type Flag } from "../utils/featureFlagEval";
const ANON_ID_KEY = "blood_donation_anon_id";

// Real backend, was just never checked from the app before (GET /feature-flags
// is public and already returns real admin-set data — FeatureFlags.tsx and
// config/db.js's seed explain the five keys this wires up). Fails open on
// every axis: no network, an unknown key, or the fetch not having finished
// yet all resolve to "enabled" — a flags outage should never silently break
// a feature that already worked before flags existed.
const FeatureFlagCtx = createContext<{
  isEnabled: (key: string) => boolean;
  // Never fails open: an unknown key or a flags outage is OFF (blocker TB-5).
  isEnabledStrict: (key: string) => boolean;
  loaded: boolean;
}>({
  isEnabled: () => true,
  isEnabledStrict: () => false,
  loaded: false,
});

export const FeatureFlagProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const [flags, setFlags] = useState<Record<string, Flag>>({});
  const [loaded, setLoaded] = useState(false);
  const [anonId, setAnonId] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(ANON_ID_KEY).then((stored) => {
      if (stored) return setAnonId(stored);
      const fresh = Math.random().toString(36).slice(2);
      AsyncStorage.setItem(ANON_ID_KEY, fresh).catch(() => {});
      setAnonId(fresh);
    });
  }, []);

  useEffect(() => {
    axios
      .get(`${API_URL}/feature-flags`)
      .then((res) => {
        const byKey: Record<string, Flag> = {};
        (res.data.flags ?? []).forEach((f: Flag) => { byKey[f.key] = f; });
        setFlags(byKey);
      })
      .catch(() => {
        // Backend unreachable — leave flags empty, isEnabled() falls back to true for every key.
      })
      .finally(() => setLoaded(true));
  }, [user?.userId]); // re-fetch on login so a just-created account gets a fresh bucket read

  const isEnabled = useMemo(() => {
    const subject = user?.userId || anonId || "anon";
    // unknown key — nothing to gate, never hide by accident
    return (key: string): boolean => evaluateFlag(flags[key], subject, key, false);
  }, [flags, user?.userId, anonId]);

  const isEnabledStrict = useMemo(() => {
    const subject = user?.userId || anonId || "anon";
    return (key: string): boolean => evaluateFlag(flags[key], subject, key, true);
  }, [flags, user?.userId, anonId]);

  // Memoized: this provider re-renders on every `user` object change (profile
  // photo sync, account edits) and on its own 3 boot-time state updates; without
  // this each of those handed all flag consumers a fresh value object.
  const value = useMemo(() => ({ isEnabled, isEnabledStrict, loaded }), [isEnabled, isEnabledStrict, loaded]);

  return <FeatureFlagCtx.Provider value={value}>{children}</FeatureFlagCtx.Provider>;
};

export const useFeatureFlag = (key: string) => useContext(FeatureFlagCtx).isEnabled(key);
export const useFeatureFlags = () => useContext(FeatureFlagCtx);
export const useFeatureFlagStrict = (key: string) => useContext(FeatureFlagCtx).isEnabledStrict(key);
