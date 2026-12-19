import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { API_URL } from "../config";
import { useAuth } from "./AuthContext";

type Flag = { key: string; status: "ga" | "beta" | "internal" | "off"; rolloutPercent: number };
const ANON_ID_KEY = "blood_donation_anon_id";

// Real backend, was just never checked from the app before (GET /feature-flags
// is public and already returns real admin-set data — FeatureFlags.tsx and
// config/db.js's seed explain the five keys this wires up). Fails open on
// every axis: no network, an unknown key, or the fetch not having finished
// yet all resolve to "enabled" — a flags outage should never silently break
// a feature that already worked before flags existed.
const FeatureFlagCtx = createContext<{ isEnabled: (key: string) => boolean; loaded: boolean }>({
  isEnabled: () => true,
  loaded: false,
});

// Stable 0-99 bucket per (subject, key) so a "beta" flag at 30% doesn't
// flicker on/off for the same user between app opens.
function bucket(subject: string, key: string): number {
  let hash = 0;
  const str = `${subject}:${key}`;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash % 100;
}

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
    return (key: string): boolean => {
      const flag = flags[key];
      if (!flag) return true; // unknown key — nothing to gate, never hide by accident
      if (flag.status === "off") return false;
      if (flag.status === "ga") return true;
      const subject = user?.userId || anonId || "anon";
      return bucket(subject, key) < flag.rolloutPercent;
    };
  }, [flags, user?.userId, anonId]);

  // Memoized: this provider re-renders on every `user` object change (profile
  // photo sync, account edits) and on its own 3 boot-time state updates; without
  // this each of those handed all flag consumers a fresh value object.
  const value = useMemo(() => ({ isEnabled, loaded }), [isEnabled, loaded]);

  return <FeatureFlagCtx.Provider value={value}>{children}</FeatureFlagCtx.Provider>;
};

export const useFeatureFlag = (key: string) => useContext(FeatureFlagCtx).isEnabled(key);
export const useFeatureFlags = () => useContext(FeatureFlagCtx);
