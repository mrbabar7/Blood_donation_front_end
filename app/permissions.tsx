import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../src/context/AuthContext";
import { useRole } from "../src/context/RoleContext";
import FirstRunPermissions from "../src/components/FirstRunPermissions";
import { getHasAskedPermissions } from "../src/services/permissionService";
import { signedInStart } from "../src/navigation/workspaceStore";

type Stage = "checking" | "permissions" | "routing";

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

  useEffect(() => {
    let cancelled = false;
    getHasAskedPermissions().then((asked) => {
      if (!cancelled) setStage(asked ? "routing" : "permissions");
    });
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
        <FirstRunPermissions onDone={() => setStage("routing")} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#E4F6F2" },
});
