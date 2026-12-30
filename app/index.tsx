import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "../src/context/AuthContext";
import { useRole } from "../src/context/RoleContext";
import AnimatedSplash from "../src/components/AnimatedSplash";
import { calls } from "../src/calls";
import { getHasAskedPermissions } from "../src/services/permissionService";
import { firstScreen } from "../src/navigation/firstScreen";

const ONBOARDED_KEY = "blood_donation_onboarded";

async function readStart() {
  try {
    const [onboarded, asked] = await Promise.all([AsyncStorage.getItem(ONBOARDED_KEY), getHasAskedPermissions()]);
    return { onboarded: !!onboarded, permissionsDone: asked, fromCall: calls.isLive() };
  } catch {
    // Unreadable storage: the first steps are shown again, which is harmless
    return { onboarded: false, permissionsDone: false, fromCall: calls.isLive() };
  }
}

// Shows the splash until the app knows who is signed in, then opens the first screen once.
export default function Splash() {
  const router = useRouter();
  const { booting, token, unconfirmed } = useAuth();
  const { mode, loadingRole } = useRole();
  const [shown, setShown] = useState(false);
  const [start, setStart] = useState<Awaited<ReturnType<typeof readStart>> | null>(null);
  const left = useRef(false);
  const handleShown = useCallback(() => setShown(true), []);

  useEffect(() => {
    let cancelled = false;
    void readStart().then((s) => !cancelled && setStart(s));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!shown || !start || booting || loadingRole || left.current) return;
    left.current = true;
    router.replace(firstScreen({ ...start, signedIn: !!token, unconfirmed: !!unconfirmed, mode }) as any);
  }, [shown, start, booting, loadingRole, token, unconfirmed, mode, router]);

  return <AnimatedSplash onComplete={handleShown} />;
}
