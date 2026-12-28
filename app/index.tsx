import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "../src/context/AuthContext";
import { useRole } from "../src/context/RoleContext";
import AnimatedSplash from "../src/components/AnimatedSplash";
import { CALL_SETUP_KEY } from "../src/components/CallAlertsChecklist";
import { getHasAskedPermissions } from "../src/services/permissionService";
import {
  getCallNotifee,
  peekPendingCallAction,
  handleCallNotifeeEvent,
} from "../src/services/callPush";
import { handleChatNotificationTap } from "../src/services/chatPush";
import {
  parseCallSignal,
  ACTION_ACCEPT,
  ACTION_DECLINE,
} from "../src/services/callNotificationLogic";
import { firstScreen } from "../src/navigation/firstScreen";
import { within } from "../src/utils/within";

const ONBOARDED_KEY = "blood_donation_onboarded";
const CALL_CHECK_MS = 4000;

async function launchedByCall(): Promise<boolean> {
  try {
    if (await peekPendingCallAction()) return true;
    const nfe = getCallNotifee();
    if (nfe?.getInitialNotification) {
      const initial = await nfe.getInitialNotification();
      if (handleChatNotificationTap(initial?.notification, "cold-start")) return false;
      const sig = parseCallSignal(initial?.notification?.data);
      if (sig?.kind === "INCOMING_CALL") {
        const id = String(initial?.pressAction?.id ?? "");
        if (id !== ACTION_DECLINE) {
          await handleCallNotifeeEvent({
            type: id === ACTION_ACCEPT ? 2 : 1,
            detail: {
              notification: initial.notification,
              pressAction: initial.pressAction,
            },
          });
        }
        return true;
      }
    }
  } catch {
    // A notification parsing failure must not prevent a normal app launch.
  }
  return false;
}

async function readStart(fromCall: boolean) {
  try {
    const [onboarded, asked, callSetup] = await Promise.all([
      AsyncStorage.getItem(ONBOARDED_KEY),
      getHasAskedPermissions(),
      Platform.OS === "android" ? AsyncStorage.getItem(CALL_SETUP_KEY) : "1",
    ]);
    return { onboarded: !!onboarded, permissionsDone: asked && !!callSetup, fromCall };
  } catch {
    // Unreadable storage: the first steps are shown again, which is harmless
    return { onboarded: false, permissionsDone: false, fromCall };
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
    // The phone's notification service answers in moments; it never holds up a normal start
    within(CALL_CHECK_MS, launchedByCall(), false)
      .then(readStart)
      .then((s) => !cancelled && setStart(s));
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
