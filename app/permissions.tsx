import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "../src/context/AuthContext";
import { useRole } from "../src/context/RoleContext";
import FirstRunPermissions from "../src/components/FirstRunPermissions";
import CallSetupSheet from "../src/components/CallSetupSheet";
import { CALL_SETUP_KEY } from "../src/components/CallAlertsChecklist";
import { getHasAskedPermissions } from "../src/services/permissionService";
import { signedInStart } from "../src/navigation/workspaceStore";

type Stage = "checking" | "permissions" | "callsetup" | "routing";

export default function FirstRunSetupRoute() {
  const router = useRouter();
  const { booting, token, unconfirmed } = useAuth();
  const { mode, loadingRole } = useRole();
  const [stage, setStage] = useState<Stage>("checking");
  const routedRef = useRef(false);
  const latest = useRef({ token, unconfirmed, mode });
  latest.current = { token, unconfirmed, mode };

  const routeToDestination = useCallback(() => {
    if (routedRef.current) return;
    routedRef.current = true;
    const { token: currentToken, mode: currentMode } = latest.current;

    if (latest.current.unconfirmed) {
      router.replace("/offline");
    } else if (!currentToken) {
      router.replace("/guest-home");
    } else {
      router.replace(signedInStart(currentMode) as any);
    }
  }, [router]);

  const afterPermissions = useCallback(async () => {
    if (Platform.OS === "android") {
      try {
        const callSetupDone = await AsyncStorage.getItem(CALL_SETUP_KEY);
        if (!callSetupDone) {
          setStage("callsetup");
          return;
        }
      } catch {
        setStage("callsetup");
        return;
      }
    }
    setStage("routing");
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const asked = await getHasAskedPermissions();
        const callSetupDone =
          Platform.OS === "android"
            ? await AsyncStorage.getItem(CALL_SETUP_KEY)
            : "1";

        if (cancelled) return;
        if (!asked) {
          setStage("permissions");
        } else if (Platform.OS === "android" && !callSetupDone) {
          setStage("callsetup");
        } else {
          setStage("routing");
        }
      } catch {
        if (!cancelled) setStage("permissions");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (stage !== "routing" || booting || loadingRole) return;
    routeToDestination();
  }, [stage, booting, loadingRole, token, mode, routeToDestination]);

  return (
    <View style={styles.container}>
      {stage === "permissions" && (
        <FirstRunPermissions onDone={afterPermissions} />
      )}
      {stage === "callsetup" && (
        <CallSetupSheet onDone={() => setStage("routing")} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#E4F6F2" },
});
