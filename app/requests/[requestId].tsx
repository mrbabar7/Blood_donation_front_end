import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "../../src/context/AuthContext";
import { useRole } from "../../src/context/RoleContext";
import { signedInStart } from "../../src/navigation/workspaceStore";
import { queueEmailRequestId } from "../../src/utils/emailRequestLink";
import { goToLogin, resetTo } from "../../src/navigation/stackReset";

export default function EmailRequestEntry() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const router = useRouter();
  const { booting, token, unconfirmed } = useAuth();
  const { mode, loadingRole } = useRole();
  useEffect(() => {
    if (booting || loadingRole || !requestId) return;
    let cancelled = false;
    (async () => {
      await queueEmailRequestId(String(requestId));
      if (cancelled || unconfirmed) return; // kept until the session is confirmed (OfflineGate)
      if (token) resetTo(router, signedInStart(mode));
      else goToLogin(router);
    })();
    return () => { cancelled = true; };
  }, [booting, loadingRole, mode, requestId, token, unconfirmed, router]);
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator /></View>;
}
