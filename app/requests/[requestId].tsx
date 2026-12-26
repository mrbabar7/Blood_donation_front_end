import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "../../src/context/AuthContext";
import { queueEmailRequestId } from "../../src/utils/emailRequestLink";
import { goToLogin, resetTo } from "../../src/navigation/stackReset";

export default function EmailRequestEntry() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const router = useRouter();
  const { booting, token } = useAuth();
  useEffect(() => {
    if (booting || !requestId) return;
    let cancelled = false;
    (async () => {
      await queueEmailRequestId(String(requestId));
      if (cancelled) return;
      if (token) resetTo(router, "/(tabs)/home");
      else goToLogin(router);
    })();
    return () => { cancelled = true; };
  }, [booting, requestId, token, router]);
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator /></View>;
}
